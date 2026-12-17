// Test-only module resolution so Node's test runner can load app modules
// directly: "@/x" resolves like the tsconfig path alias, and Next's
// "server-only" marker becomes an empty module. Used only by tests.
import { existsSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const candidates = ["", ".ts", ".tsx", ".mts", ".js", "/index.ts", "/index.tsx"];

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") {
    return { url: "data:text/javascript,export {};", shortCircuit: true };
  }
  // Next's package has no "exports" map, so ESM needs the file name.
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }
  if (specifier.startsWith("@/")) {
    const base = path.join(root, specifier.slice(2));
    for (const suffix of candidates) {
      const file = base + suffix;
      if (existsSync(file) && !file.endsWith(path.sep) && (suffix || /\.[mc]?[jt]sx?$/.test(file))) {
        return { url: pathToFileURL(file).href, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}

// App files use type-only imports without the `type` keyword, which Node's
// built-in type stripping cannot tell apart from value imports. Compile app
// TypeScript with the project's own TypeScript instead (types are elided).
let ts;
export async function load(url, context, nextLoad) {
  if (url.startsWith("file:") && /\.(ts|tsx|mts)$/.test(url) && !url.includes("/node_modules/")) {
    ts ??= (await import("typescript")).default;
    const { readFile } = await import("node:fs/promises");
    const source = await readFile(fileURLToPath(url), "utf8");
    const output = ts.transpileModule(source, {
      fileName: fileURLToPath(url),
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        sourceMap: false
      }
    });
    return { format: "module", source: output.outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
