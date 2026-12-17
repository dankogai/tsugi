// WAT text -> wasm binary: watr, with one mistake of its put right.
//
// watr 5.13.8 writes the number of a supertype as a single byte, where it
// takes more than one from 128 on: LEB128, as every other number does. So a
// program with more unions and function types than that gets a module that
// no engine reads. Here the type section is read again and each of those
// numbers is written in full, going by the names in the text.
import { compile } from "watr";

// The bytes that begin a type, as the binary format has them.
const REC = 0x4e;
const SUB = 0x50;
const SUB_FINAL = 0x4f;
const ARRAY = 0x5e;
const STRUCT = 0x5f;
const FUNC = 0x60;
const REF = 0x64;
const REF_NULL = 0x63;

function uleb(n: number): number[] {
  const out: number[] = [];
  while (n > 127) {
    out.push(n % 128 + 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}

// The number of the supertype of each type that has one, in order. The types
// come before the imports, and what a program's own strings say after those.
function supertypes(wat: string): number[] {
  const types = wat.slice(0, wat.indexOf("\n  (import "));
  const numbers = new Map<string, number>();
  const found: number[] = [];
  for (
    const m of types.matchAll(/\(type (\$\S+) \((?:sub (?:final )?(\$\S+))?/g)
  ) {
    if (m[2] !== undefined) found.push(numbers.get(m[2])!);
    numbers.set(m[1], numbers.size);
  }
  return found;
}

export function assemble(wat: string): Uint8Array {
  const module = compile(wat);
  const parents = supertypes(wat);
  if (parents.every((n) => n < 128)) return module;

  // The eight bytes a module begins with, then the type section.
  let at = 8;
  const number = () => {
    let n = 0;
    for (let unit = 1;; unit *= 128) {
      const b = module[at++];
      n += b % 128 * unit;
      if (b < 128) return n;
    }
  };
  const wrong = (): never => {
    throw new Error("the type section of watr's module is not as expected");
  };
  if (module[at++] !== 1) wrong();
  const size = number();
  const start = at;
  const end = start + size;
  const out: number[] = [];
  let copied = start;
  let next = 0;

  const value = () => {
    const b = module[at++];
    // The number of a type, or a byte for a type such as `any`: a signed
    // number, as long as an unsigned one.
    if (b === REF || b === REF_NULL) number();
  };
  const values = () => {
    for (let n = number(); n > 0; n--) value();
  };
  const field = () => {
    value();
    at++;
  };
  const type = () => {
    const kind = module[at++];
    if (kind === REC) {
      for (let n = number(); n > 0; n--) type();
    } else if (kind === SUB || kind === SUB_FINAL) {
      const count = number();
      if (count > 1) wrong();
      if (count === 1) {
        const parent = parents[next++];
        if (module[at] !== parent % 256) wrong();
        for (; copied < at; copied++) out.push(module[copied]);
        out.push(...uleb(parent));
        copied = ++at;
      }
      type();
    } else if (kind === STRUCT) {
      for (let n = number(); n > 0; n--) field();
    } else if (kind === ARRAY) {
      field();
    } else if (kind === FUNC) {
      values();
      values();
    } else {
      wrong();
    }
  };
  for (let n = number(); n > 0; n--) type();
  if (at !== end || next !== parents.length) wrong();
  for (; copied < end; copied++) out.push(module[copied]);

  const head = [...module.subarray(0, 9), ...uleb(out.length)];
  const whole = new Uint8Array(head.length + out.length + module.length - end);
  whole.set(head);
  whole.set(out, head.length);
  whole.set(module.subarray(end), head.length + out.length);
  return whole;
}
