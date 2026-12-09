import { fetchFile } from "@/lib/github";
import { isSafeName, isSafePath } from "@/lib/parse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const owner = q.get("owner"), repo = q.get("repo"), path = q.get("path");
  if (!isSafeName(owner) || !isSafeName(repo) || !isSafePath(path))
    return Response.json({ error: "Invalid request" }, { status: 400 });
  try {
    const content = await fetchFile(owner, repo, path);
    return Response.json({ content: content.slice(0, 200_000) });
  } catch (e: any) {
    return Response.json({ error: e.message || "Failed to read file" }, { status: e.status ?? 500 });
  }
}
