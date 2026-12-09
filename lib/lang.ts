const map: Record<string, string> = {
  ts: "typescript", tsx: "tsx", js: "javascript", jsx: "jsx", mjs: "javascript", cjs: "javascript",
  py: "python", java: "java", go: "go", rs: "rust", c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp",
  cs: "csharp", rb: "ruby", php: "php", swift: "swift", kt: "kotlin", json: "json", md: "markdown",
  yml: "yaml", yaml: "yaml", html: "markup", xml: "markup", vue: "markup", css: "css", scss: "scss",
  sh: "bash", sql: "sql", toml: "toml",
};
export const langFor = (path: string) => map[path.split(".").pop()?.toLowerCase() ?? ""] ?? "text";
