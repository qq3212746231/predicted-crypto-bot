// Grader entrypoint: copy PREDICTED.json to the output directory. No network, no secrets.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(out, { recursive: true });
copyFileSync(join(here, "PREDICTED.json"), join(out, "PREDICTED.json"));
console.log("PREDICTED.json copied to", out);
