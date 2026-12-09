import { runAgent } from "@/lib/agent";
import { getRepoData } from "@/lib/cache";
import { isSafeName } from "@/lib/parse";
import { suggestFollowUps } from "@/lib/suggest";
import type { AgentEvent } from "@/lib/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const SUGGEST_TIMEOUT_MS = 8000;
const SUGGEST_DEADLINE_MS = 45_000; // skip suggestions if the answer already used most of maxDuration

// Streams newline-delimited JSON events: text | tool | files | error | done
export async function POST(req: Request) {
  const { messages, owner, repo } = await req.json();
  if (
    !isSafeName(owner) ||
    !isSafeName(repo) ||
    !Array.isArray(messages) ||
    !messages.length
  )
    return Response.json({ error: "Bad request" }, { status: 400 });

  const clean = messages
    .filter(
      (m: any) =>
        (m?.role === "user" || m?.role === "model") &&
        typeof m.text === "string",
    )
    .map((m: any) => ({ role: m.role, text: m.text.slice(0, 4000) }));

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const started = Date.now();
      let answer = "";
      let files: string[] = [];
      let failed = false;
      const emit = (e: AgentEvent) => {
        if (e.type === "text") answer += e.text;
        else if (e.type === "files") files = e.files;
        else if (e.type === "error") failed = true;
        controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      };
      try {
        const data = await getRepoData(owner, repo);
        await runAgent(clean, data, emit);

        // Optional extra: never let it break or delay the answer beyond a short timeout.
        if (
          !failed &&
          answer.trim().length > 40 &&
          Date.now() - started < SUGGEST_DEADLINE_MS
        ) {
          try {
            const asked = clean
              .filter((m) => m.role === "user")
              .map((m) => m.text);
            const items = await Promise.race([
              suggestFollowUps(data, asked, answer, files),
              new Promise<string[]>((_, rej) =>
                setTimeout(() => rej(new Error("timeout")), SUGGEST_TIMEOUT_MS),
              ),
            ]);
            if (items.length) emit({ type: "suggestions", items });
          } catch {
            /* suggestions are best-effort */
          }
        }
      } catch (e: any) {
        emit({ type: "error", message: e.message || "Something went wrong" });
      }
      emit({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
