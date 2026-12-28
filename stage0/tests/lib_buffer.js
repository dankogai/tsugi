export function test(lib, say) {
  say(Object.keys(lib).join(" "));
  lib.fill(1.5);
  say(lib.total());
  lib.resize(1_000_000n);
  lib.put(999_999n, 4);
  say(lib.total());
  lib.resize(3n);
  say(lib.total());
  try {
    lib.put(3n, 1);
  } catch (e) {
    say(e.message);
  }
}
