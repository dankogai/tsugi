export function test(lib, say) {
  const tell = (f) => {
    try {
      say(f());
    } catch (e) {
      say(e.message);
    }
  };
  tell(() => lib.bytes(1000));
  tell(() => lib.bytes(2 ** 30));
  tell(() => lib.numbers(1000));
  tell(() => lib.numbers(2 ** 27));
  tell(() => lib.numbers(-1));
}
