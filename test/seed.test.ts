/**
 * The seed the page gives its first world on load.
 *
 * Three things are checked, and only the first is about arithmetic. The ENDS must
 * be reachable: `random()` returning 0 and returning its largest value below 1 have
 * to land on SEED_MIN and SEED_MAX exactly, which is what tells an inclusive draw
 * from one that is short a value at either end — the two mutations that would still
 * look plausible across a thousand samples. The DRAW must never be zero, because
 * `Rng` normalises 0 to a fixed constant and the field would then be naming a seed
 * the stream did not use. And the SHAPE must be a whole number, because it is
 * assigned to a field a person reads and retypes: a fraction there is a seed that
 * cannot be typed back in.
 *
 * What is deliberately NOT asserted is uniformity. A statistical test over this
 * range would be measuring `Math.random`, not this function, and would fail for
 * reasons that have nothing to do with the page.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { randomSeed, SEED_MIN, SEED_MAX } from '../src/ui/seed.js';

test('the ends of the range are both reachable', () => {
  // The inclusive endpoints. A draw of `floor(random() * (max - min))` loses the
  // top value and would still pass every test below; one that adds 1 but starts at
  // 0 loses the bottom.
  assert.equal(randomSeed(() => 0), SEED_MIN);
  assert.equal(randomSeed(() => 1 - Number.EPSILON), SEED_MAX);
});

test('a seed is a whole number in range and never zero', () => {
  for (let i = 0; i < 10_000; i++) {
    const seed = randomSeed();
    assert.ok(Number.isInteger(seed), `seed ${seed} is not a whole number`);
    assert.ok(seed >= SEED_MIN && seed <= SEED_MAX, `seed ${seed} is outside ${SEED_MIN}..${SEED_MAX}`);
    assert.notEqual(seed, 0, 'zero is normalised away by Rng, so it cannot be the seed a world is built from');
  }
});

test('successive loads do not all get the same world', () => {
  // The defect this replaces: every load building the 2024 world. One draw in range
  // is not evidence of a draw that varies.
  const seeds = new Set(Array.from({ length: 200 }, () => randomSeed()));
  assert.ok(seeds.size > 190, `200 loads produced ${seeds.size} distinct seeds`);
});


