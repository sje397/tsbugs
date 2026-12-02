/**
 * The seed a freshly loaded page gives its first world.
 *
 * The page used to open on seed 2024, so every reader's first world was the same
 * world — and it was the world the measurements in `web/README.md` were taken on,
 * which makes a figure read like a property of the simulation rather than of one
 * run of it. A fresh seed per load is what makes the form a true record of what is
 * on screen: a seed worth keeping can be read off the field, noted, and typed back
 * in, and a seed that produced something worth reporting can be quoted.
 *
 * The range is small and decimal on purpose: this is a number a person reads,
 * retypes and compares, not a hash, so up to five digits and never zero. Zero is
 * excluded because `Rng` normalises it to a fixed constant (`normaliseSeed`), so a
 * world "built at seed 0" is a world whose stream never used the 0 the field would
 * be showing.
 */
export const SEED_MIN = 1;
export const SEED_MAX = 99_999;

/**
 * A seed drawn from `random`, which is a source of numbers in [0, 1) — the same
 * contract as `Math.random`. Injected rather than reached for so both ends of the
 * interval can be exercised in a test instead of sampled and hoped over, and so the
 * draw is not a second global the simulation code depends on.
 *
 * `random()` is consumed exactly once, whatever it returns, because the caller
 * assigns the result to a field a person may be watching.
 */
export function randomSeed(random: () => number = Math.random): number {
  return SEED_MIN + Math.floor(random() * (SEED_MAX - SEED_MIN + 1));
}
