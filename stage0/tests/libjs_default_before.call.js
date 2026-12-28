export async function test(lib, say) {
  say([lib.area(3), lib.area(3, 4), lib.area(3, undefined)]);
  say([lib.sum(2), lib.sum(2, 5), lib.sum(2, undefined, 1), lib.sum(2, 5, 1)]);
  say([lib.twice(2), lib.twice(2, 3)]);
  say([lib.named("a"), lib.named("a", "b")]);
  const b = new Uint8Array([1, 2, 3]);
  say([lib.size(b), lib.size(b, 7)]);
  say([lib.once(4), lib.count(), lib.once(4, 1), lib.count()]);
  say([lib.flag(true), lib.flag(false), lib.flag(true, true)]);
  say([await lib.later(2), await lib.later(2, 3)]);
  lib.keep(1);
  const one = lib.held();
  lib.keep(1, 2);
  say([one, lib.held()]);
}
