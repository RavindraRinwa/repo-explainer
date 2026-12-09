"use client";
import ReactMarkdown from "react-markdown";
import CodeBlock from "./CodeBlock";

// The model sometimes writes LaTeX like $\ge 7$ or $35^\circ\text{C}$. This app has no math renderer,
// so convert simple inline math to plain Unicode text. Code blocks and inline code are left untouched.
const SYMBOLS: [RegExp, string][] = [
  [/\\geq?(?![a-zA-Z])/g, "≥"],
  [/\\leq?(?![a-zA-Z])/g, "≤"],
  [/\\neq?(?![a-zA-Z])/g, "≠"],
  [/\\approx(?![a-zA-Z])/g, "≈"],
  [/\\times(?![a-zA-Z])/g, "×"],
  [/\\cdot(?![a-zA-Z])/g, "·"],
  [/\\pm(?![a-zA-Z])/g, "±"],
  [/\\(?:rightarrow|to)(?![a-zA-Z])/g, "→"],
  [/\\circ(?![a-zA-Z])/g, "°"],
  [/\\%/g, "%"],
  [/\\[,; ]/g, " "],
];

function mathToText(m: string): string {
  let s = m;
  for (const [re, rep] of SYMBOLS) s = s.replace(re, rep);
  return s
    .replace(/\\(?:text|mathrm|textbf|mathbf)\{([^}]*)\}/g, "$1")
    .replace(/\^\s*°/g, "°")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMath(text: string): string {
  if (!text.includes("$")) return text;
  // Odd indexes are code (fenced or inline) and must not be modified.
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return (
        seg
          .replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => mathToText(m))
          // Same rule as Pandoc: no space just inside the $ signs, and no digit right after the closing $.
          // This keeps currency such as "$5 to $10" intact.
          .replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g, (_, m) =>
            mathToText(m),
          )
      );
    })
    .join("");
}

export default function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        components={{
          code({ node, className, children, ...props }) {
            const m = /language-(\w+)/.exec(className || "");
            const code = String(children).replace(/\n$/, "");
            if (!m && !code.includes("\n"))
              return (
                <code className="inline-code" {...props}>
                  {children}
                </code>
              );
            return <CodeBlock code={code} lang={m?.[1] ?? "text"} />;
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {cleanMath(text)}
      </ReactMarkdown>
    </div>
  );
}
