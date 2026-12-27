// Made by `tsugi build --lib --js` of libjs_types.tsugi.
// The types of what libjs_types.js gives out.

export function greet(name: string): string;
export function count(name: string): number;
export function turned(xs: Uint8Array): Uint8Array;
export function square(x: bigint): bigint;
export function not(b: boolean): boolean;
export function half(x: number): number;
export function single(x: number): number;
export function more(n: bigint): bigint;
export function most(): bigint;
export function same(n: bigint): bigint;
export function next(n: number): number;
export function least(): number;
export function any(x: unknown): unknown;
export function kind(x: unknown): string;
export function at(i: number): string;
export function hi(name: string): void;
export function part(name: string): void;
export function over(): void;
/** @param $0 class */
declare function $delete($0: number): number;
export { $delete as delete };
export function exports(memory: number): number;
export function call(x: number, y: number): number;
