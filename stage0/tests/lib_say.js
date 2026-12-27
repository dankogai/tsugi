export function test(lib, say, wasm) {
  const { exports, imports } = WebAssembly.Module;
  const module = new WebAssembly.Module(wasm);
  say(imports(module).map((i) => i.name).join(" "));
  say(exports(module).map((e) => e.name).join(" "));
  say(lib.twice(1.5));
  try {
    lib.end();
  } catch (e) {
    say(e.message);
  }
  say(lib.twice(2.5));
}
