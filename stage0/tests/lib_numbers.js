export async function test(lib, say, wasm) {
  // It asks nothing of a host, and is ready once it is made.
  say(WebAssembly.Module.imports(new WebAssembly.Module(wasm)).length);
  const { instance } = await WebAssembly.instantiate(wasm);
  say(instance.exports.area(3, 4));

  say(Object.keys(lib).join(" "));
  say(lib.area(3, 4));
  say(lib.half(3));
  say(lib.sum(100n));
  say(BigInt.asUintN(64, lib.same(2n ** 64n - 1n)));
  say(lib.least());
  say(lib.prime(4));
  say(lib.next(254));
  say(lib.most(true));
  say([lib.not(false), lib.not(true)]);
  say([lib.count(), lib.count(), lib.reset(), lib.count()]);
  say(lib.far(1));

  // What is wrong is an Error, and the library can still be called.
  const wrong = [
    () => lib.prime(9),
    () => lib.next(255),
    () => lib.next(256),
    () => lib.next(-1),
    () => lib.next(1.5),
    () => lib.next(NaN),
    () => lib.next(),
    () => lib.prime(2 ** 31),
  ];
  for (const f of wrong) {
    try {
      say(f());
    } catch (e) {
      say(e.constructor.name + ": " + e.message);
    }
  }
  say(lib.prime(0));
}
