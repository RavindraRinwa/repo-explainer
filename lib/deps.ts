import type { Dep, TreeEntry } from "./types";
import { fetchFile } from "./github";

export function parsePackageJson(text: string): Dep[] {
  try {
    const pkg = JSON.parse(text);
    const out: Dep[] = [];
    for (const [name, version] of Object.entries(pkg.dependencies ?? {})) out.push({ name, version: String(version), dev: false });
    for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) out.push({ name, version: String(version), dev: true });
    return out;
  } catch {
    return [];
  }
}

export function parseRequirements(text: string): Dep[] {
  return text
    .split("\n")
    .map((l) => l.split("#")[0].trim())
    .filter((l) => l && !l.startsWith("-"))
    .map((l) => {
      const m = l.match(/^([A-Za-z0-9_.\-\[\]]+)\s*([<>=!~].*)?$/);
      return m ? { name: m[1], version: (m[2] ?? "").trim() || "any", dev: false } : null;
    })
    .filter((d): d is Dep => d !== null);
}

export async function loadDeps(owner: string, repo: string, tree: TreeEntry[]): Promise<Dep[]> {
  const has = (p: string) => tree.some((f) => f.path === p);
  const out: Dep[] = [];
  if (has("package.json")) out.push(...parsePackageJson(await fetchFile(owner, repo, "package.json").catch(() => "")));
  if (has("requirements.txt")) out.push(...parseRequirements(await fetchFile(owner, repo, "requirements.txt").catch(() => "")));
  return out;
}

const STACK_HINTS: Record<string, string> = {
  next: "Next.js", react: "React", vue: "Vue", svelte: "Svelte", "@angular/core": "Angular",
  express: "Express", fastify: "Fastify", koa: "Koa", "@nestjs/core": "NestJS",
  tailwindcss: "Tailwind CSS", typescript: "TypeScript", mongoose: "MongoDB (Mongoose)", prisma: "Prisma",
  vite: "Vite", webpack: "Webpack", jest: "Jest", vitest: "Vitest",
  django: "Django", flask: "Flask", fastapi: "FastAPI", numpy: "NumPy", pandas: "pandas",
  torch: "PyTorch", tensorflow: "TensorFlow", sqlalchemy: "SQLAlchemy",
};

export function detectStack(deps: Dep[]): string[] {
  const names = new Set(deps.map((d) => d.name.toLowerCase()));
  return Object.entries(STACK_HINTS).filter(([k]) => names.has(k)).map(([, v]) => v);
}

const ENTRY = [
  /^(src\/)?(index|main|app|server|cli)\.(js|ts|jsx|tsx|mjs|py|go|rs|java|c|cpp)$/,
  /^app\/(page|layout)\.(tsx|jsx|ts|js)$/,
  /^pages\/(index|_app)\.(tsx|jsx|ts|js)$/,
  /^(manage|setup|wsgi|asgi)\.py$/,
  /^cmd\/[^/]+\/main\.go$/,
  /^src\/main\/java\/.+\/(Main|Application)\.java$/,
];

export function detectEntryPoints(tree: TreeEntry[]): string[] {
  return tree.filter((f) => ENTRY.some((re) => re.test(f.path))).map((f) => f.path).slice(0, 8);
}
