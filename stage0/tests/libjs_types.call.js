export async function test(lib, say) {
  const tell = (f) => {
    try {
      const x = f();
      say(typeof x + " " + String(x));
    } catch (e) {
      say(e.constructor.name + ": " + e.message);
    }
  };
  say(Object.keys(lib).sort().join(" "));
  tell(() => lib.greet("Dan"));
  tell(() => lib.greet(""));
  tell(() => lib.greet("\u{1f363}\ufeff\0").length);
  tell(() => lib.greet("\ud800").codePointAt(7));
  tell(() => lib.greet("\u00e9".repeat(50000)).length);
  tell(() => lib.count("abc"));
  tell(() => lib.turned(new Uint8Array([1, 2, 3])));
  tell(() => lib.turned(new Uint8Array(40000)).length);
  tell(() => lib.turned(new Uint8Array()) instanceof Uint8Array);
  tell(() => lib.square(-12345678901234567890n));
  tell(() => lib.not(false));
  tell(() => lib.half(3));
  tell(() => lib.single(3));
  tell(() => lib.more(1n));
  tell(() => lib.most());
  tell(() => lib.same(2n ** 63n));
  tell(() => lib.next(41));
  tell(() => lib.least());
  tell(() => lib.any(null));
  tell(() => lib.any(undefined));
  tell(() => lib.any(lib) === lib);
  tell(() => lib.kind(null));
  tell(() => lib.at(1));
  tell(() => lib.delete(5));
  tell(() => lib.exports(6));
  tell(() => lib.call(7, 8));

  // What is wrong, and a call that goes well after each.
  tell(() => lib.at(2));
  tell(() => lib.next(255));
  tell(() => lib.next(256));
  tell(() => lib.next(1.5));
  tell(() => lib.next("1"));
  tell(() => lib.next());
  tell(() => lib.more(2n ** 63n));
  tell(() => lib.more(-(2n ** 63n)));
  tell(() => lib.more(2n ** 64n));
  tell(() => lib.more(1));
  tell(() => lib.same(-1n));
  tell(() => lib.same(2n ** 64n));
  tell(() => lib.greet(5));
  tell(() => lib.greet());
  tell(() => lib.greet(null));
  tell(() => lib.turned([1, 2]));
  tell(() => lib.turned({ length: 2 }));
  tell(() => lib.square(5));
  tell(() => lib.not(1));
  tell(() => lib.over());
  tell(() => lib.at(0));

  // The console has a line at a time.
  const { log, error } = console;
  console.log = (line) => say("log " + JSON.stringify(line));
  console.error = (line) => say("error " + JSON.stringify(line));
  lib.hi("one\ntwo");
  lib.part("a");
  lib.part("b\nc");
  lib.hi("three");
  await null;
  lib.part("d");
  await null;
  console.log = log;
  console.error = error;
}
