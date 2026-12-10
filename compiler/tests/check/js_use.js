// What js_use.tsugi uses: functions of JavaScript, each declared there
// with the type it is used by.
export const twice = (x) => x * 2;
export const next = (n) => n + 1n;
export const describe = (x) => typeof x + " " + x;
export const not = (b) => !b;
export const shout = (s) => s.toUpperCase() + "!";
export const reversed = (b) => b.slice().reverse();
export const square = (n) => n * n;
export const same = (x) => x;
export const join = (...all) => all.map(describe).join(", ");
export const epoch = () => new Date(0);
export const iso = (d) => d.toISOString();
export const nothing = () => null;
export const missing = () => undefined;
export const isNull = (x) => x === null;
export const later = (s) =>
  new Promise((done) => setTimeout(() => done(s + ", later"), 5));
export const soon = async (n) => n * 2n;
let kept = 0;
export const keep = (n) => {
  kept = n;
};
export const held = () => kept;
