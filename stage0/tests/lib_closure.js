export function test(lib, say) {
  say(Object.keys(lib).join(" "));
  say(lib.hypot(3, 4));
  say(lib.more(5));
  say(lib.same(255));
  try {
    lib.same(256);
  } catch (e) {
    say(e.message);
  }
}
