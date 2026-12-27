export async function test(lib, say) {
  say(lib.ready());
  say(lib.sum(1));
  say(lib.loud("a"));
  const all = await Promise.allSettled([lib.less(5), lib.less(-1)]);
  for (const one of all) say(one.value ?? String(one.reason));
  say(await lib.less(6));
}
