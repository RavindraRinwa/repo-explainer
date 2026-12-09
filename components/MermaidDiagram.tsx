"use client";
import { useEffect, useId, useState } from "react";
import CodeBlock from "./CodeBlock";
import { useDark } from "./useDark";

export default function MermaidDiagram({ code }: { code: string }) {
  const dark = useDark();
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default" });
        await mermaid.parse(code); // throws on invalid syntax
        const out = await mermaid.render(id, code);
        if (alive) {
          setSvg(out.svg);
          setFailed(false);
        }
      } catch {
        if (alive) {
          setFailed(true);
          setSvg(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, dark, id]);

  if (failed)
    return (
      <div>
        <p className="text-sm text-muted">The diagram could not be drawn. Here is its source:</p>
        <CodeBlock code={code} lang="text" />
      </div>
    );
  if (!svg) return <p className="text-sm text-muted">Drawing diagram…</p>;
  return <div className="overflow-x-auto rounded-md border border-line bg-panel p-3" dangerouslySetInnerHTML={{ __html: svg }} />;
}
