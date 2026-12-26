
let rand_seed = 0;

export function set_rand_seed(seed: number) {
  rand_seed = seed;
}

export function get_rand_seed(): number {
  return rand_seed;
}

/**
 * Portable random number generator implementing the recursion:
 * IX = 16807 * IX MOD (2**(31) - 1)
 * Using only 32 bits, including sign.
 */
export function randint(): number {
  let k1;
  let ix = rand_seed;

  k1 = Math.floor(ix / 127773);
  ix = 16807 * (ix - k1 * 127773) - k1 * 2836;
  if (ix < 0) ix += 2147483647;
  rand_seed = ix;

  return ix;
}

export function rand255(): number {
  return randint() & 255;
}

/**
 * Generate a random number between 0 and 255.
 * This is the version used in the 6502 Elites.
 */
export function gen_rnd_number(rnd_seed: { a: number; b: number; c: number; d: number }): number {
  let a, x;

  x = (rnd_seed.a * 2) & 0xFF;
  a = x + rnd_seed.c;
  if (rnd_seed.a > 127) a++;
  rnd_seed.a = a & 0xFF;
  rnd_seed.c = x;

  a = Math.floor(a / 256); /* a = any carry left from above */
  x = rnd_seed.b;
  a = (a + x + rnd_seed.d) & 0xFF;
  rnd_seed.b = a;
  rnd_seed.d = x;
  return a;
}
