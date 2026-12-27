// Made by `tsugi build --lib --js` of libjs_async.tsugi.
// The types of what libjs_async.js gives out.

export function text(x: string): Promise<string>;
export function bytes(x: Uint8Array): Promise<Uint8Array>;
export function float(x: number): Promise<number>;
export function single(x: number): Promise<number>;
export function yes(x: boolean): Promise<boolean>;
export function i64(x: bigint): Promise<bigint>;
export function u64(): Promise<bigint>;
export function i32(x: number): Promise<number>;
export function i16(x: number): Promise<number>;
export function i8(x: number): Promise<number>;
export function u32(x: number): Promise<number>;
export function u16(x: number): Promise<number>;
export function u8(x: number): Promise<number>;
export function big(x: bigint): Promise<bigint>;
export function any(x: unknown): Promise<unknown>;
export function nothing(): Promise<void>;
export function at(i: number, seconds: number): Promise<number>;
export function soon(i: number): Promise<number>;
export function made(): number;
export function later(x: number): Promise<number>;
