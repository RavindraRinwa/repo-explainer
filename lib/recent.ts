const KEY = "recent-repos";

export function getRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function addRecent(full: string) {
  try {
    const next = [full, ...getRecent().filter((x) => x.toLowerCase() !== full.toLowerCase())].slice(0, 8);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}
