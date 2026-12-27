// The work of bigint.tsugi with the BigInt of the JavaScript engine:
// each function here does what the tsugi of the same name does, and
// gives the same number.

const modulus = 1_000_000_007n;

function factorial(n) {
  let product = 1n;
  for (let i = 2; i <= n; i++) product *= BigInt(i);
  return product;
}

function fibonacci(n) {
  let a = 0n;
  let b = 1n;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

const bitWidth = (x) => x === 0n ? 0 : x.toString(2).length;

function made(bits, seed) {
  let x = BigInt(seed);
  while (bitWidth(x) < bits) x = x * x + BigInt(seed);
  return x >> BigInt(bitWidth(x) - bits);
}

// base ** exponent modulo m, by squaring: JavaScript has none of its own.
function powmod(base, exponent, m) {
  let out = 1n % m;
  let b = base % m;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) out = out * b % m;
    e >>= 1n;
    if (e > 0n) b = b * b % m;
  }
  return out;
}

export function work(name, n) {
  // 50 of the largest, and of smaller ones as many as make as many bits.
  const products = Math.trunc(5_000_000 / n);
  const quotients = Math.trunc(2_500_000 / n);
  if (name === "factorial") return factorial(n) % modulus;
  if (name === "fibonacci") return fibonacci(n) % modulus;
  if (name === "power") return 3n ** BigInt(n) % modulus;
  if (name === "multiply") {
    const a = made(n, 3);
    const b = made(n, 7);
    let sum = 0n;
    for (let i = 0; i < products; i++) sum += (a + BigInt(i)) * b % modulus;
    return sum % modulus;
  }
  if (name === "square") {
    const a = made(n, 3);
    let sum = 0n;
    for (let i = 0; i < products; i++) {
      const x = a + BigInt(i);
      sum += x * x % modulus;
    }
    return sum % modulus;
  }
  if (name === "divide") {
    const a = made(2 * n, 3);
    const b = made(n, 7);
    let sum = 0n;
    for (let i = 0; i < quotients; i++) sum += (a + BigInt(i)) / b % modulus;
    return sum % modulus;
  }
  if (name === "modpow") {
    const m = made(n, 3) | 1n;
    const e = made(n, 5);
    let sum = 0n;
    for (let i = 0; i < 5; i++) {
      sum += powmod(made(n - 1, 7) + BigInt(i), e, m);
    }
    return sum % modulus;
  }
  if (name === "text") {
    const a = made(n, 3);
    let count = 0;
    for (let i = 0; i < 5; i++) count += (a + BigInt(i)).toString().length;
    return BigInt(count);
  }
  if (name === "parse") {
    const digits = made(n, 3).toString();
    let sum = 0n;
    for (let i = 0; i < 5; i++) sum += BigInt(digits) % modulus + BigInt(i);
    return sum % modulus;
  }
  if (name === "small") {
    let x = 1n;
    const m = 2n ** 127n - 1n;
    for (let i = 0; i < n; i++) x = (x * x + BigInt(i)) % m;
    return x % modulus;
  }
  if (name === "collatz") {
    let x = 2n ** BigInt(n) - 1n;
    let steps = 0;
    while (x !== 1n) {
      x = (x & 1n) === 0n ? x >> 1n : 3n * x + 1n;
      steps++;
    }
    return BigInt(steps);
  }
  return 0n;
}

// `deno run bigint.js NAME N` says what `bigint.wasm NAME N` says.
if (import.meta.main && Deno.args.length >= 2) {
  console.log(work(Deno.args[0], Number(Deno.args[1])).toString());
}
