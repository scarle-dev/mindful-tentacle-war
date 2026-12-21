const test = require('node:test');
const assert = require('node:assert');
const Flashes = require('../js/flashes.js');

test('messages that arrive together are shown one after another', () => {
  const queue = Flashes.create();
  ['a', 'b', 'c'].forEach((x) => queue.add(x));
  const seen = [];
  let seconds = 0;
  while (queue.busy() && seconds < 60) {
    const now = queue.tick(0.05);
    seconds += 0.05;
    if (now && seen[seen.length - 1] !== now.item) seen.push(now.item);
  }
  assert.deepStrictEqual(seen, ['a', 'b', 'c']);
  assert.ok(Math.abs(seconds - 3 * Flashes.SHOW) < 0.5, `took ${seconds}`);
});

test('each message fades in, rests and dissolves', () => {
  const queue = Flashes.create();
  queue.add('a');
  assert.strictEqual(queue.tick(0).opacity, 0);
  const rest = queue.tick(Flashes.IN + 0.5);
  assert.strictEqual(rest.opacity, 1);
  assert.strictEqual(rest.leaving, false);
  const end = queue.tick(Flashes.SHOW - Flashes.IN - 0.6);
  assert.ok(end.opacity < 0.2 && end.leaving);
  assert.strictEqual(queue.tick(0.2), null);
});
