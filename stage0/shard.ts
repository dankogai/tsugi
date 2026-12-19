// The tests can be shared among several runs, each on a machine of its own
// or side by side on one: with TSUGI_SHARD=K/N in the environment a run is
// the Kth of N, counted from 1, and takes every Nth of the tests, so that
// the N of them together take each once. Without it, or without leave to
// read it, a run takes them all.

function given(): [number, number] {
  const name = "TSUGI_SHARD";
  const env = { name: "env", variable: name } as const;
  if (Deno.permissions.querySync(env).state !== "granted") return [1, 1];
  const said = Deno.env.get(name);
  if (said === undefined || said === "") return [1, 1];
  const found = /^([0-9]+)\/([0-9]+)$/.exec(said);
  const k = Number(found?.[1]);
  const n = Number(found?.[2]);
  if (found === null || k < 1 || k > n) {
    throw new Error(name + " is `" + said + "`: expected K/N, K from 1 to N");
  }
  return [k, n];
}

const [k, n] = given();

// Whether the test at `index`, of those in a list, is this run's.
export function mine(index: number): boolean {
  return index % n === k - 1;
}

// Whether this run leads, and has the tests that are not shared out.
export const lead = k === 1;

// ` (K/N)`, to say in the name of a test which part it is, or nothing.
export const part = n === 1 ? "" : " (" + k + "/" + n + ")";
