import { callGemini } from "@/lib/gemini";
import { fetchFile } from "@/lib/github";
import { isSafeName, isSafePath } from "@/lib/parse";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { owner, repo, path } = await req.json();
  if (!isSafeName(owner) || !isSafeName(repo) || !isSafePath(path))
    return Response.json({ error: "Invalid request" }, { status: 400 });
  try {
    const all = (await fetchFile(owner, repo, path)).split("\n");
    const lines = all.slice(0, 400);
    const numbered = lines.map((l, i) => `${i + 1}: ${l}`).join("\n");
    const note = all.length > 400 ? `\n(Only the first 400 of ${all.length} lines are shown.)` : "";
    const system =
      "You are a senior engineer explaining source code to a developer who has never seen it. Only describe what is in the file.";
    const prompt = `Explain the file \`${path}\` from ${owner}/${repo}.

Format:
1. One short paragraph on the file's purpose and where it fits.
2. Then walk through it in logical blocks. Start each block with a bold heading like **Lines 12-30: what this block does**, followed by a clear explanation of how it works and why.
3. End with "Things to watch" listing gotchas or non-obvious details, if any.${note}

FILE:
${numbered}`;
    return Response.json({ explanation: await callGemini(prompt, system) });
  } catch (e: any) {
    return Response.json({ error: e.message || "Failed to explain file" }, { status: e.status ?? 500 });
  }
}
