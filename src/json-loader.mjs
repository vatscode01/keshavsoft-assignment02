import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Node < 18.20 only supports `assert { type: "json" }`, while @keshavsoft/kschema uses `with { type: "json" }`.
export async function load(url, context, nextLoad) {
  if (url.includes("@keshavsoft/kschema") && url.endsWith(".js")) {
    const source = await fs.readFile(fileURLToPath(url), "utf8");
    if (source.includes('with { type: "json" }')) {
      return {
        format: "module",
        shortCircuit: true,
        source: source.replaceAll('with { type: "json" }', 'assert { type: "json" }')
      };
    }
  }
  return nextLoad(url, context);
}

