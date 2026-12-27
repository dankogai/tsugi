// Checks files one after another, in a process of its own: see
// compiler_test.ts. On its standard input are the size of the compiler in
// four bytes, the compiler, and then a line for each file, with ` --js`,
// ` --lib` or ` --lib --js` after it if that is how to build it. It answers
// each with a line: what is wrong, as JSON writes it, or `""`.

import { agree, agreeBoth, agreeJs, agreeLib } from "./agree.ts";

const input = Deno.stdin.readable.getReader();
let have = new Uint8Array(0);

// Whether there is more on standard input, which is then in `have` too.
async function more(): Promise<boolean> {
  const { value, done } = await input.read();
  if (done) return false;
  const both = new Uint8Array(have.length + value.length);
  both.set(have);
  both.set(value, have.length);
  have = both;
  return true;
}

// The next `n` bytes.
async function take(n: number): Promise<Uint8Array> {
  while (have.length < n) {
    if (!await more()) throw new Error("the standard input ends early");
  }
  const taken = have.slice(0, n);
  have = have.slice(n);
  return taken;
}

const size = new DataView((await take(4)).buffer).getUint32(0);
const wasm = await take(size);
while (true) {
  const end = have.indexOf(10);
  if (end < 0) {
    if (await more()) continue;
    break;
  }
  const line = new TextDecoder().decode((await take(end + 1)).slice(0, end));
  const file = line.replace(/( --(js|lib))+$/, "");
  let said = "";
  try {
    if (file === line) agree(wasm, file);
    else if (line.endsWith(" --lib --js")) agreeBoth(wasm, file);
    else if (line.endsWith(" --js")) agreeJs(wasm, file);
    else agreeLib(wasm, file);
  } catch (e) {
    said = e instanceof Error ? e.message : String(e);
    if (!said.startsWith(file)) said = line + ": " + said;
  }
  console.log(JSON.stringify(said));
}
