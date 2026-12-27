export const shout = (x) => x.toUpperCase() + "!";

export async function slow(x) {
  await new Promise((done) => setTimeout(done, 1));
  if (x < 0) throw new RangeError("less than nothing");
  return x + 1;
}
