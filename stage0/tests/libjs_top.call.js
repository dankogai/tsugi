export function test(lib, say) {
  say(lib.prime());
  try {
    say(lib.ask(3));
  } catch (e) {
    say(e.message);
  }
  say(lib.ask(0));
}
