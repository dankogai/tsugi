export function test(lib, say) {
  say(Object.keys(lib).sort().join(" "));
  say(lib.挨拶("弾"));
  say(lib["🍣"](3));
  say(lib.new("はい", true) + lib.new("はい", false));
}
