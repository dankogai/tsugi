export async function test(lib, say) {
  say(lib.ready());
  say(lib.sum(1));
  say(lib.loud("a"));
  // An integer that is not of its type is not made one that is.
  say(lib.most());
  try {
    say(lib.over());
  } catch (e) {
    say(String(e));
  }
  say(await lib.back(2n ** 62n));
  say(await lib.back(2n ** 64n).catch(String));
  const all = await Promise.allSettled([lib.less(5), lib.less(-1)]);
  for (const one of all) say(one.value ?? String(one.reason));
  say(await lib.less(6));
}
