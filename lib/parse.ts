// Safe to import on both client and server.
export function parseUrl(input: string): { owner: string; repo: string } | null {
  const s = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^github\.com\//i, "");
  const m = s.match(/^([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

// Owner/repo/path values go into GitHub API URLs, so validate them strictly.
export function isSafeName(s: unknown): s is string {
  return typeof s === "string" && /^[\w.-]{1,100}$/.test(s) && s !== "." && s !== "..";
}

export function isSafePath(p: unknown): p is string {
  return typeof p === "string" && p.length > 0 && p.length < 300 && !p.startsWith("/") && !p.split("/").includes("..");
}
