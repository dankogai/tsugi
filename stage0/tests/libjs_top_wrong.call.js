export function test(e, say) {
  say(e.constructor.name + ": " + e.message);
}
