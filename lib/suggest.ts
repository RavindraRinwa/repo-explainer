import { callGemini } from "./gemini";
import type { RepoData } from "./types";

const MAX_ITEMS = 3;
const MAX_LEN = 110;

// Turns the model's reply into a clean list of questions. Accepts a JSON array
// (optionally fenced) and falls back to one-question-per-line text.
export function parseSuggestions(
  raw: string,
  alreadyAsked: string[] = [],
): string[] {
  const text = raw.replace(/```(?:json)?/gi, "").trim();
  let items: unknown[] = [];
  try {
    const j = JSON.parse(text);
    items = Array.isArray(j)
      ? j
      : Array.isArray((j as any)?.questions)
        ? (j as any).questions
        : [];
  } catch {
    items = text
      .split("\n")
      .map((l) =>
        l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/^["']|["',]+$/g, ""),
      );
  }
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const seen = new Set(alreadyAsked.map(norm));
  const out: string[] = [];
  for (const it of items) {
    if (typeof it !== "string") continue;
    const q = it.trim().replace(/\s+/g, " ");
    if (q.length < 8 || q.length > MAX_LEN || !q.includes(" ")) continue;
    if (seen.has(norm(q))) continue;
    seen.add(norm(q));
    out.push(q);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

// Suggests follow-up questions grounded in the last answer and the repo's real file paths.
export async function suggestFollowUps(
  r: RepoData,
  askedQuestions: string[],
  answer: string,
  filesRead: string[],
): Promise<string[]> {
  const prompt = `A developer is exploring the GitHub repo ${r.owner}/${r.repo} with an AI assistant.
Suggest ${MAX_ITEMS} follow-up questions they are likely to ask next.

Rules:
- Each question must be answerable by reading this repo's code.
- Be specific: mention real files, modules or functions from the answer or the file list when possible.
- Cover different angles (for example: a deeper look at one part, a related part, how it is tested or configured).
- Under ${MAX_LEN} characters, written in the developer's voice ("How does ...?", "Where is ...?").
- Do not repeat questions already asked.
Return ONLY a JSON array of ${MAX_ITEMS} strings.

Questions already asked:
${askedQuestions
  .slice(-6)
  .map((q) => `- ${q.slice(0, 200)}`)
  .join("\n")}

Latest answer (truncated):
${answer.slice(0, 2500)}

Files the assistant read: ${filesRead.join(", ") || "none"}
Repo stack: ${r.stack.join(", ") || "unknown"}

FILE PATHS (sample):
${r.tree
  .map((f) => f.path)
  .slice(0, 120)
  .join("\n")}`;

  const raw = await callGemini(prompt, undefined, {
    responseMimeType: "application/json",
    temperature: 0.7,
  });
  return parseSuggestions(raw, askedQuestions);
}
