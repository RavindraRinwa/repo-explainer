"use client";
import type { RepoData } from "@/lib/types";
import DependencyList from "./DependencyList";
import Markdown from "./Markdown";

export default function OverviewCard({ data, onOpenFile }: { data: RepoData; onOpenFile: (p: string) => void }) {
  const total = Object.values(data.languages).reduce((a, b) => a + b, 0) || 1;
  const langs = Object.entries(data.languages).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const color = (i: number) => `hsl(${(i * 47 + 210) % 360} 55% 50%)`;

  return (
    <div className="space-y-6 p-4 sm:p-5">
      <section>
        <h2 className="text-xl font-semibold">{data.owner}/{data.repo}</h2>
        {data.description && <p className="mt-1 text-muted">{data.description}</p>}
        <p className="mt-2 text-sm text-muted">
          {data.stars.toLocaleString()} stars · default branch <span className="font-mono">{data.branch}</span> · {data.tree.length} files indexed
        </p>
      </section>

      {langs.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Languages</h3>
          <div className="flex h-2 overflow-hidden rounded-full bg-line">
            {langs.map(([name, bytes], i) => (
              <div key={name} style={{ width: `${(bytes / total) * 100}%`, background: color(i) }} title={name} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {langs.map(([name, bytes], i) => (
              <li key={name} className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color(i) }} />
                {name} <span className="text-muted">{((bytes / total) * 100).toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.stack.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Detected stack</h3>
          <div className="flex flex-wrap gap-2">
            {data.stack.map((s) => (
              <span key={s} className="rounded-md border border-line bg-panel px-2 py-0.5 text-sm">{s}</span>
            ))}
          </div>
        </section>
      )}

      {data.entryPoints.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">Likely entry points</h3>
          <div className="flex flex-wrap gap-2">
            {data.entryPoints.map((p) => (
              <button key={p} onClick={() => onOpenFile(p)} className="btn font-mono">{p}</button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="mb-2 text-sm font-semibold">Dependencies ({data.deps.length})</h3>
        <DependencyList deps={data.deps} />
      </section>

      {data.readme && (
        <section>
          <details className="rounded-md border border-line bg-panel p-4">
            <summary className="cursor-pointer text-sm font-semibold">README</summary>
            <div className="mt-3">
              <Markdown text={data.readme.slice(0, 6000)} />
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
