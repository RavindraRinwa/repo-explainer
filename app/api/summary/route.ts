import { getRepoData } from "@/lib/cache";
import { callGemini } from "@/lib/gemini";
import { isSafeName } from "@/lib/parse";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const cache = new Map<string, { summary: string; mermaid: string }>();

export async function POST(req: Request) {
  const { owner, repo } = await req.json();
  if (!isSafeName(owner) || !isSafeName(repo)) return Response.json({ error: "Invalid repo" }, { status: 400 });
  const key = `${owner}/${repo}`.toLowerCase();
  const hit = cache.get(key);
  if (hit) return Response.json(hit);

  try {
    const d = await getRepoData(owner, repo);
    const prompt = `Describe the architecture of ${owner}/${repo}.

Output exactly two parts, in this order:
PART 1: a markdown summary. Start with 2 sentences on what the project does, then a bullet list explaining the purpose of each top-level folder or key module.
Then a line containing only: ---MERMAID---
PART 2: only a Mermaid diagram of the main modules and how they depend on each other. Rules: start with "graph TD", at most 12 nodes, node ids are simple letters (A, B, C), labels are plain words in square brackets with no quotes, parentheses or special characters. No code fences.

Description: ${d.description ?? "n/a"}
Stack: ${d.stack.join(", ") || "unknown"}
Entry points: ${d.entryPoints.join(", ") || "unknown"}
README (truncated):
${d.readme.slice(0, 2000)}

FILE PATHS:
${d.tree.map((f) => f.path).slice(0, 400).join("\n")}`;

    const text = await callGemini(prompt);
    const [head, diagram = ""] = text.split("---MERMAID---");
    const result = { summary: head.trim(), mermaid: diagram.replace(/```(?:mermaid)?/g, "").trim() };
    cache.set(key, result);
    return Response.json(result);
  } catch (e: any) {
    return Response.json({ error: e.message || "Failed to summarise" }, { status: e.status ?? 500 });
  }
}
