"use client";
import { useMemo, useState } from "react";
import type { TreeEntry } from "@/lib/types";

type N = { name: string; path: string; file: boolean; kids: Map<string, N> };

function build(entries: TreeEntry[]): N {
  const root: N = { name: "", path: "", file: false, kids: new Map() };
  for (const { path } of entries) {
    let cur = root;
    const parts = path.split("/");
    parts.forEach((p, i) => {
      let next = cur.kids.get(p);
      if (!next) {
        next = { name: p, path: parts.slice(0, i + 1).join("/"), file: i === parts.length - 1, kids: new Map() };
        cur.kids.set(p, next);
      }
      cur = next;
    });
  }
  return root;
}

const sorted = (n: N) =>
  [...n.kids.values()].sort((a, b) => Number(a.file) - Number(b.file) || a.name.localeCompare(b.name));

function Row({ n, depth, selected, onSelect }: { n: N; depth: number; selected: string | null; onSelect: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const pad = { paddingLeft: 8 + depth * 14 };
  if (n.file) {
    return (
      <button
        onClick={() => onSelect(n.path)}
        style={pad}
        className={`block w-full truncate py-1 pr-2 text-left font-mono text-[0.8125rem] hover:bg-line ${selected === n.path ? "bg-line text-accent" : ""}`}
        title={n.path}
      >
        {n.name}
      </button>
    );
  }
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        style={pad}
        aria-expanded={open}
        className="block w-full truncate py-1 pr-2 text-left font-mono text-[0.8125rem] font-medium hover:bg-line"
      >
        <span className="inline-block w-4 text-muted">{open ? "▾" : "▸"}</span>
        {n.name}
      </button>
      {open && sorted(n).map((k) => <Row key={k.path} n={k} depth={depth + 1} selected={selected} onSelect={onSelect} />)}
    </div>
  );
}

export default function FileTree({ entries, selected, onSelect }: { entries: TreeEntry[]; selected: string | null; onSelect: (p: string) => void }) {
  const root = useMemo(() => build(entries), [entries]);
  const [q, setQ] = useState("");
  const matches = q ? entries.filter((e) => e.path.toLowerCase().includes(q.toLowerCase())).slice(0, 100) : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="p-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${entries.length} files`}
          aria-label="Filter files"
          className="w-full rounded-md border border-line bg-bg px-2 py-1 text-sm placeholder:text-muted"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        {q ? (
          matches.length ? (
            matches.map((m) => (
              <button
                key={m.path}
                onClick={() => onSelect(m.path)}
                className={`block w-full truncate px-2 py-1 text-left font-mono text-[0.8125rem] hover:bg-line ${selected === m.path ? "text-accent" : ""}`}
              >
                {m.path}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-sm text-muted">No files match.</p>
          )
        ) : (
          sorted(root).map((n) => <Row key={n.path} n={n} depth={0} selected={selected} onSelect={onSelect} />)
        )}
      </div>
    </div>
  );
}
