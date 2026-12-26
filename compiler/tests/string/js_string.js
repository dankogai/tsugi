// What js_string.tsugi uses: a string of JavaScript's is UTF-16, and one
// of tsugi's the UTF-8 of the same code points.
export const shout = (s) => s.toUpperCase() + "!";
export const units = (s) => s.length;
export const points = (s) => [...s].length;
export const greet = (name) => `こんにちは、${name}さん`;
export const later = async (s) => s + "…";
export const parse = (s) => JSON.parse(s);
export const show = (v) => JSON.stringify(v);
export const encode = (s) => new TextEncoder().encode(s);
