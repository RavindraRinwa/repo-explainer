import { fetchFile } from "./github";
import { streamTurn } from "./gemini";
import { isSafePath } from "./parse";
import { semanticSearch } from "./semantic";
import type { AgentEvent, RepoData } from "./types";

const MAX_STEPS = 10;
const PAGE = 300; // lines returned per read_file call

const tools = [
  {
    functionDeclarations: [
      {
        name: "read_file",
        description:
          "Read a file from the repo. Returns numbered lines. Use start_line to page through long files.",
        parameters: {
          type: "OBJECT",
          properties: {
            path: { type: "STRING" },
            start_line: { type: "INTEGER" },
          },
          required: ["path"],
        },
      },
      {
        name: "search_code",
        description:
          "Semantic search over the CODE itself. Describe what you are looking for in natural language (e.g. 'where retries are handled', 'how errors are returned to the client') and get the 3 most relevant code chunks with file path and line numbers. Also lists files whose path contains the query.",
        parameters: {
          type: "OBJECT",
          properties: { query: { type: "STRING" } },
          required: ["query"],
        },
      },
      {
        name: "list_dir",
        description:
          "List the entries directly inside a folder. Use an empty path for the repo root.",
        parameters: {
          type: "OBJECT",
          properties: { path: { type: "STRING" } },
        },
      },
    ],
  },
];

const pathMatches = (r: RepoData, q: string) =>
  r.tree
    .filter((f) => f.path.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 25)
    .map((f) => f.path);

async function searchCode(
  query: string,
  r: RepoData,
  emit: (e: AgentEvent) => void,
): Promise<string> {
  const paths = pathMatches(r, query).slice(0, 5);
  const pathBlock = paths.length
    ? `\n\nFiles with matching paths:\n${paths.join("\n")}`
    : "";
  try {
    const { hits, coverage, warning } = await semanticSearch(
      r,
      query,
      (message) => emit({ type: "status", message }),
    );
    const body = hits
      .map((h, i) => {
        const code = h.text
          .split("\n")
          .map((l, j) => `${h.start + j}: ${l}`)
          .join("\n");
        return `[${i + 1}] ${h.path}:${h.start}-${h.end} (similarity ${h.score.toFixed(2)})\n${code}`;
      })
      .join("\n\n");
    const note = `\n\n(${coverage}.${warning ? " " + warning : ""} Use read_file with start_line for more context around a chunk.)`;
    return (body || "No semantic matches.") + pathBlock + note;
  } catch (e: any) {
    // Never fail the whole answer because embeddings are unavailable: degrade to path search.
    const all = pathMatches(r, query);
    return `Semantic search unavailable (${e.message}). Falling back to path matches only:\n${all.join("\n") || "No matches"}`;
  }
}

async function runTool(
  name: string,
  args: any,
  r: RepoData,
  emit: (e: AgentEvent) => void,
): Promise<string> {
  if (name === "read_file") {
    const path = args?.path;
    if (!isSafePath(path)) return "Error: invalid path";
    if (!r.tree.some((f) => f.path === path))
      return "Error: file not in tree. Use search_code or list_dir.";
    try {
      const lines = (await fetchFile(r.owner, r.repo, path)).split("\n");
      const start = Math.max(1, Number(args?.start_line) || 1);
      const slice = lines.slice(start - 1, start - 1 + PAGE);
      const end = start - 1 + slice.length;
      const body = slice.map((l, i) => `${start + i}: ${l}`).join("\n");
      return end < lines.length
        ? `${body}\n[showing lines ${start}-${end} of ${lines.length}; call again with start_line=${end + 1} for more]`
        : body;
    } catch (e: any) {
      return `Error: ${e.message}`;
    }
  }
  if (name === "search_code") {
    const q = String(args?.query ?? "").toLowerCase();
    if (!q) return "Error: empty query";
    return searchCode(String(args.query), r, emit);
  }
  if (name === "list_dir") {
    const p = String(args?.path ?? "").replace(/^\/+|\/+$/g, "");
    const prefix = p ? p + "/" : "";
    const set = new Set<string>();
    for (const f of r.tree) {
      if (!f.path.startsWith(prefix)) continue;
      const rest = f.path.slice(prefix.length);
      const i = rest.indexOf("/");
      set.add(i < 0 ? rest : rest.slice(0, i) + "/");
    }
    return [...set].sort().join("\n") || "Empty or not found";
  }
  return "Unknown tool";
}

export async function runAgent(
  messages: { role: "user" | "model"; text: string }[],
  r: RepoData,
  emit: (e: AgentEvent) => void,
) {
  const system = `You explain the GitHub repository ${r.owner}/${r.repo} to a developer.
Use the tools to read the relevant files BEFORE answering; never guess about code you have not read.
For questions about behaviour ("where is X handled", "how does Y work"), call search_code with a natural-language description first: it searches the code contents, not just file names. Then read_file around the best chunk if you need more context.
Cite code as \`path:line\`. Keep answers concise and concrete.

FILE TREE:
${r.tree
  .map((f) => f.path)
  .join("\n")
  .slice(0, 30_000)}

README (truncated):
${r.readme.slice(0, 3000)}`;

  const contents: any[] = messages
    .slice(-10)
    .map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
  const filesRead = new Set<string>();
  let sawText = false;
  let needSep = false;

  const onText = (t: string) => {
    if (needSep) {
      emit({ type: "text", text: "\n\n" });
      needSep = false;
    }
    sawText = true;
    emit({ type: "text", text: t });
  };

  for (let step = 0; step < MAX_STEPS; step++) {
    const parts = await streamTurn(
      { systemInstruction: { parts: [{ text: system }] }, contents, tools },
      onText,
    );
    const calls = parts.filter((p) => p.functionCall);

    if (!calls.length) {
      if (!sawText)
        emit({
          type: "error",
          message: "The model returned no answer. Try rephrasing.",
        });
      emit({ type: "files", files: [...filesRead] });
      return;
    }

    contents.push({ role: "model", parts });
    const responses: any[] = [];
    for (const c of calls) {
      const { name, args } = c.functionCall;
      emit({
        type: "tool",
        name,
        arg: String(args?.path ?? args?.query ?? ""),
      });
      if (name === "read_file" && typeof args?.path === "string")
        filesRead.add(args.path);
      responses.push({
        functionResponse: {
          name,
          response: { result: await runTool(name, args, r, emit) },
        },
      });
    }
    contents.push({ role: "user", parts: responses });
    if (sawText) needSep = true;
  }

  emit({
    type: "text",
    text: "\n\nI hit the step limit. Ask something more specific and I'll dig in.",
  });
  emit({ type: "files", files: [...filesRead] });
}
