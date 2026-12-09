import type { Dep } from "@/lib/types";

export default function DependencyList({ deps }: { deps: Dep[] }) {
  if (!deps.length) return <p className="text-sm text-muted">No package.json or requirements.txt found at the repo root.</p>;
  return (
    <div className="max-h-72 overflow-y-auto rounded-md border border-line">
      <table className="w-full text-left text-sm">
        <tbody>
          {deps.map((d) => (
            <tr key={d.name + d.dev} className="border-b border-line last:border-0">
              <td className="px-3 py-1.5 font-mono">{d.name}</td>
              <td className="px-3 py-1.5 font-mono text-muted">{d.version}</td>
              <td className="px-3 py-1.5 text-right text-xs text-muted">{d.dev ? "dev" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
