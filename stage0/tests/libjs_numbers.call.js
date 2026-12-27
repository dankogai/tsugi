export function test(lib, say) {
  const tell = (f) => {
    try {
      const x = f();
      say(typeof x + " " + String(x));
    } catch (e) {
      say(e.constructor.name + ": " + e.message);
    }
  };
  tell(() => lib.half(3));
  tell(() => lib.half(-0) === 0);
  tell(() => lib.half(NaN));
  tell(() => lib.half("3"));
  tell(() => lib.half(3n));
  tell(() => lib.half());
  tell(() => lib.half(null));
  tell(() => lib.half(true));
  tell(() => lib.half({ valueOf: () => 3 }));
  tell(() => lib.single(1.5));
  tell(() => lib.single(1.5, 3));
  tell(() => lib.single(1.5, undefined));
  tell(() => lib.single(1.5, "3"));
  tell(() => lib.single("1.5"));
  tell(() => lib.shown(1, "a"));
  tell(() => lib.shown("1", "a"));
  tell(() => lib.shown(1, 2));
  tell(() => lib.half(4));
  tell(() => lib.twice(4));
  tell(() => lib.twice(4, 3));
}
