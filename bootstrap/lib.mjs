// Calls a library as the test beside it does: for test.sh, which gives the
// path of both without `.wasm` and `.js`, in Deno, Node and Bun. One that is
// built with `--js` too is the JavaScript file made beside it, or the error if
// that does not open.
import { readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { library, memoryHost } from "../host/tsugi.js";

const path = process.argv[2];
let said = "";
const write = (bytes) => said += new TextDecoder().decode(bytes);
const wasm = new Uint8Array(readFileSync(path + ".wasm"));
const load = (end) => import(pathToFileURL(path + end).href);
const both = /[\\/]libjs[^\\/]*$/.test(path);
const { test } = await load(both ? ".call.js" : ".js");
await test(
  both ? await load(".js").catch((e) => e) : await library(wasm, memoryHost({ write })),
  (line) => said += line + "\n",
  wasm,
);
process.stdout.write(said);
