"use client";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import CopyButton from "./CopyButton";
import { useDark } from "./useDark";

export default function CodeBlock({ code, lang = "text", lineNumbers = false }: { code: string; lang?: string; lineNumbers?: boolean }) {
  const dark = useDark();
  return (
    <div className="my-3 overflow-hidden rounded-md border border-line">
      <div className="flex items-center justify-between border-b border-line bg-code px-3 py-1">
        <span className="font-mono text-xs text-muted">{lang}</span>
        <CopyButton text={code} />
      </div>
      <SyntaxHighlighter
        language={lang}
        style={dark ? oneDark : oneLight}
        showLineNumbers={lineNumbers}
        customStyle={{ margin: 0, borderRadius: 0, fontSize: "0.8125rem", background: "var(--code)" }}
        codeTagProps={{ style: { fontFamily: "var(--font-mono)" } }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
