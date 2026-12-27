export async function test(lib, say) {
  for (const [name, x] of Object.entries(lib)) {
    say(name + " " + (typeof x === "function" ? "function" : String(x)));
  }
  say([lib.add, lib.later, lib.hello].map((f) => f.name).join(" "));
  say(await lib.void);
  say(await lib.coming);
  const tell = (f) => {
    try {
      say(f());
    } catch (e) {
      say(e.constructor.name + ": " + e.message);
    }
  };
  tell(() => [lib.add(1), lib.add(1, 1), lib.add(1, undefined)]);
  tell(() => lib.twice(2));
  say(await lib.later("a"));
  tell(() => [lib.pow(3), lib.pow(3, 3), lib.pow(3, undefined)]);
  tell(() => lib.pow(3, null));
  tell(() => lib.hello());
  tell(() => lib.hello("Dan"));
  tell(() => lib.hello(undefined, 9));
  tell(() => lib.hello(undefined));
  tell(() => lib.hello(null));
  tell(() => lib.hello("Dan", 2 ** 31));
  tell(() => lib.all());
  tell(() => lib.all(7n, 8n, false, new Uint8Array(1), 9n, 1.5));
  tell(() => lib.all(undefined, undefined, undefined, undefined, 1n));
  tell(() => lib.all(7));
}
