// fannkuch: every permutation of 1 to 10, in the order of the Computer
// Language Benchmarks Game's fannkuch-redux, each flipped, its first n
// reversed while its first is n, until it is 1: small arrays. The
// checksum, the flips of each added and taken away in turn, and the most
// flips of any.
function fannkuch(n) {
  const perm = new Array(n).fill(0);
  const perm1 = Array.from({ length: n }, (_, i) => i);
  const count = new Array(n).fill(0);
  let maxFlips = 0;
  let checksum = 0;
  let sign = 1;
  let r = n;
  for (;;) {
    for (; r !== 1; r--) count[r - 1] = r;
    for (let i = 0; i < n; i++) perm[i] = perm1[i];
    let flips = 0;
    for (let k = perm[0]; k !== 0; k = perm[0]) {
      for (let i = 0, j = k; i < j; i++, j--) {
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      flips++;
    }
    maxFlips = Math.max(maxFlips, flips);
    checksum += sign * flips;
    sign = -sign;
    // The next permutation.
    for (;;) {
      if (r === n) return [checksum, maxFlips];
      const first = perm1[0];
      for (let i = 0; i < r; i++) perm1[i] = perm1[i + 1];
      perm1[r] = first;
      if (--count[r] > 0) break;
      r++;
    }
  }
}

const [checksum, maxFlips] = fannkuch(10);
console.log(`${checksum} ${maxFlips}`);
