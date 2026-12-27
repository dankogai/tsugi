// Calls a library as the test beside it does: for test.sh, which gives the
// path of both without `.wasm` and `.js`, in Deno, Node and Bun.
import { readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { library, memoryHost } from "../host/tsugi.js";

const path = process.argv[2];
let said = "";
const write = (bytes) => said += new TextDecoder().decode(bytes);
const wasm = new Uint8Array(readFileSync(path + ".wasm"));
const { test } = await import(pathToFileURL(path + ".js").href);
await test(
  await library(wasm, memoryHost({ write })),
  (line) => said += line + "\n",
  wasm,
);
process.stdout.write(said);
