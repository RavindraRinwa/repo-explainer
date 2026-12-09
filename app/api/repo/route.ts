import { getRepoData } from "@/lib/cache";
import { isSafeName } from "@/lib/parse";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { owner, repo } = await req.json();
    if (!isSafeName(owner) || !isSafeName(repo)) return Response.json({ error: "Invalid repo" }, { status: 400 });
    return Response.json(await getRepoData(owner, repo));
  } catch (e: any) {
    return Response.json({ error: e.message || "Failed to load repo" }, { status: e.status ?? 500 });
  }
}
