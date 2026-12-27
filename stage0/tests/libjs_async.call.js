export async function test(lib, say) {
  const tell = async (f) => {
    try {
      const x = await f();
      say(typeof x + " " + String(x));
    } catch (e) {
      say(e.constructor.name + ": " + e.message);
    }
  };
  await tell(() => lib.text("abc"));
  await tell(() => lib.bytes(new Uint8Array([1, 2])));
  await tell(() => lib.float(3));
  await tell(() => lib.single(3));
  await tell(() => lib.yes(true));
  await tell(() => lib.i64(-5n));
  await tell(() => lib.u64());
  await tell(() => lib.i32(-6));
  await tell(() => lib.i16(-7));
  await tell(() => lib.i8(-8));
  await tell(() => lib.u32(4294967295));
  await tell(() => lib.u16(9));
  await tell(() => lib.u8(255));
  await tell(() => lib.big(9n));
  await tell(() => lib.any(null));
  await tell(() => lib.nothing());
  await tell(() => lib.later(1.5));

  // All at once, two of them wrong: each is told of its own.
  const all = [lib.at(0, 0.004), lib.at(9, 0.002), lib.at(1, 0), lib.at(5, 0)];
  say(all.every((p) => p instanceof Promise) + " " + lib.made());
  for (const one of await Promise.allSettled(all)) {
    say(one.status + " " + (one.value ?? one.reason.message));
  }
  // What is wrong before anything is waited for rejects the Promise too.
  const p = lib.soon(2);
  await tell(() => p);
  await tell(() => lib.text(5));
  await tell(() => lib.soon(0));
}
