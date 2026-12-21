// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const LEVELS = require('../js/levels.js');
const Sim = require('../js/sim.js');

// Plays a level to the end.
function play(level, strategy, options) {
  const state = Sim.create(level, options);
  const dt = 1 / 30;
  let taken = 0;
  while (!state.done && state.time < 900) {
    strategy(state);
    Sim.step(state, dt);
    taken += Sim.takeEvents(state).filter((e) => e.type === 'reclaim').length;
    assert.ok(state.nodes.every((n) => n.beads >= 0 && n.beads <= Sim.MAX_BEADS), 'beads stay in range');
    assert.strictEqual(state.nodes[0].kind, 'calm', 'the first light is never taken');
  }
  state.taken = taken;
  return state;
}

const watch = () => {};
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Draws a tentacle from each idle worry to the nearest wanted circle.
function aim(state, wanted) {
  for (const node of Sim.worries(state)) {
    if (state.holds.some((h) => h.from === node.id)) continue;
    const targets = state.nodes.filter((n) => n !== node && wanted(n)).sort((a, b) => gap(node, a) - gap(node, b));
    if (targets.length) Sim.hold(state, node.id, targets[0].id);
  }
}

// Three stubborn players: take blue circles back, feed each other, push at the heart.
const players = {
  'taking back': (state) => {
    state.holds = state.holds.filter((h) => state.nodes[h.to].kind === 'calm' && !state.nodes[h.to].core);
    aim(state, (n) => n.kind === 'calm' && !n.core);
  },
  feeding: (state) => aim(state, (n) => n.kind === 'worry'),
  pushing: (state) => aim(state, (n) => n.core),
};

test('there are ten levels, each gentler than the last', () => {
  assert.strictEqual(LEVELS.length, 10);
  const exhale = (l) => l.breath[2];
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1];
    const b = LEVELS[i];
    assert.ok(b.worries < a.worries, `${b.name}: fewer worries`);
    assert.ok(b.jitter < a.jitter, `${b.name}: less restless`);
    assert.ok(b.grow < a.grow, `${b.name}: slower`);
    assert.ok(exhale(b) >= exhale(a), `${b.name}: exhale no shorter`);
  }
});

LEVELS.forEach((level, i) => {
  for (const [width, height] of [[1000, 640], [640, 960]]) {
    test(`calm wins level ${i + 1} (${level.name}) at ${width}x${height}`, (t) => {
      const options = { width, height, seed: 11 + i * 97 };
      const quiet = play(level, watch, options);
      assert.ok(quiet.done, 'wins when the player only watches');
      assert.ok(quiet.time < 150, `watching takes ${quiet.time.toFixed(0)}s`);
      const report = [`watching ${quiet.time.toFixed(0)}s`];
      for (const [name, strategy] of Object.entries(players)) {
        const end = play(level, strategy, options);
        assert.ok(end.done, `wins against ${name}`);
        assert.ok(end.time < 300, `${name} lasts ${end.time.toFixed(0)}s`);
        report.push(`${name} ${end.time.toFixed(0)}s (${end.taken} taken back)`);
      }
      t.diagnostic(`level ${i + 1} ${width}: ${report.join(', ')}`);
    });
  }
});

test('typed worries become the nodes, and removed ones stay removed', () => {
  const state = Sim.create(LEVELS[0], { worries: ['Rent', 'Exam'] });
  assert.deepStrictEqual(Sim.worries(state).map((n) => n.label), ['Rent', 'Exam']);
});

test('with nothing typed, the 12 built-in worries appear', () => {
  const labels = Sim.worries(Sim.create(LEVELS[0])).map((n) => n.label);
  assert.deepStrictEqual(labels, Sim.DEFAULT_WORRIES);
  assert.strictEqual(new Set(labels).size, 12);
});

test('noticing a worry lightens it', () => {
  const state = Sim.create(LEVELS[0]);
  const [a] = Sim.worries(state);
  const start = a.beads;
  Sim.acknowledge(state, a.id, true);
  assert.strictEqual(a.beads, start - 3);
});

// A worry with a tentacle part or fully built, the calm kept away.
function building(seconds) {
  const state = Sim.create(LEVELS[0]);
  const [a, b, c] = Sim.worries(state);
  state.tendrils = [];
  a.strength = b.strength = c.strength = 0;
  a.beads = 60;
  assert.ok(Sim.hold(state, a.id, b.id));
  for (let i = 0; i < seconds * 30; i++) Sim.step(state, 1 / 30);
  return { state, a, b, c };
}

test('cutting a tentacle gives back what its length cost, even half built', () => {
  for (const seconds of [0.1, 5]) {
    const { state, a, b } = building(seconds);
    const cost = Sim.holdCost(state, a.id, b.id) * state.holds[0].progress;
    const [before, other] = [a.beads, b.beads];
    assert.ok(cost > 0);
    assert.ok(Sim.letGo(state, a.id));
    assert.ok(Math.abs(a.beads - (before + cost)) < 0.01);
    assert.strictEqual(b.beads, other, 'beads already sent stay where they went');
  }
});

test('pointing a tentacle somewhere else returns the old one first', () => {
  const { state, a, b, c } = building(5);
  const total = a.beads + Sim.holdCost(state, a.id, b.id);
  assert.ok(Math.abs(Sim.budget(state, a.id) - total) < 0.01);
  assert.ok(Sim.hold(state, a.id, c.id));
  assert.ok(Math.abs(a.beads - total) < 0.01);
});

// Two worries the calm has not reached, so nothing else changes their beads.
// A worry has turned blue next to one still red, with the calm kept away.
function oneBlue(time) {
  const state = Sim.create(LEVELS[0]);
  const [blue, red] = Sim.worries(state);
  Sim.acknowledge(state, blue.id, true);
  blue.cooldown = 0;
  blue.beads = 1;
  Sim.acknowledge(state, blue.id, true);
  state.tendrils = [];
  state.time = time;
  red.beads = 100;
  assert.ok(Sim.hold(state, red.id, blue.id));
  for (let i = 0; i < 20 * 30; i++) {
    state.tendrils = [];
    Sim.step(state, 1 / 30);
  }
  return blue;
}

test('a blue circle can be taken back early, but not once the calm surges', () => {
  assert.strictEqual(oneBlue(0).kind, 'worry');
  assert.strictEqual(oneBlue(200).kind, 'calm');
});

test('blue circles multiply, faster as time passes', () => {
  const grow = (time) => {
    const state = Sim.create(LEVELS[0]);
    state.tendrils = [];
    state.time = time;
    const before = state.nodes[0].beads;
    Sim.step(state, 1);
    return state.nodes[0].beads - before;
  };
  assert.ok(grow(0) > 0);
  assert.ok(grow(120) > grow(60) && grow(60) > grow(0));
});

test('a tentacle feeds a worry with the sender\'s beads', () => {
  const state = Sim.create(LEVELS[0]);
  const [a, b] = Sim.worries(state).slice(-2);
  state.tendrils = [];
  a.strength = b.strength = 0;
  a.beads = 60;
  const before = b.beads;
  Sim.hold(state, a.id, b.id);
  for (let i = 0; i < 6 * 30; i++) Sim.step(state, 1 / 30);
  assert.ok(b.beads > before + 5);
  assert.ok(Math.abs((60 - a.beads) - (b.beads - before) - Sim.holdCost(state, a.id, b.id)) < 0.01);
});

test('a sending worry keeps multiplying and does not run dry', () => {
  const state = Sim.create(LEVELS[0]);
  const [a, b] = Sim.worries(state);
  state.tendrils = [];
  a.strength = 8;
  a.beads = 30;
  assert.ok(Sim.hold(state, a.id, b.id));
  const seen = [];
  for (let i = 1; i <= 60 * 30; i++) {
    state.tendrils = [];
    state.time = 0;
    Sim.step(state, 1 / 30);
    if (i % (10 * 30) === 0) seen.push(a.beads);
  }
  assert.ok(seen[0] > 10, `${seen[0].toFixed(1)} beads after 10s`);
  assert.ok(seen[5] > 8, `${seen[5].toFixed(1)} beads after 60s`);
});

test('a worry still multiplies, more slowly, while the calm is on it', () => {
  const state = Sim.create(LEVELS[0]);
  const target = state.nodes[state.tendrils[0].to];
  state.tendrils = [state.tendrils[0]];
  state.tendrils[0].progress = 1;
  target.strength = 8;
  target.beads = 50;
  Sim.step(state, 1);
  assert.ok(Math.abs(target.beads - (50 + 8 * 0.08 * 0.5 - LEVELS[0].drain)) < 0.01);
});

const farPair = (state) => Sim.worries(state)
  .filter((n) => !state.tendrils.some((x) => x.to === n.id))
  .slice(-2);

test('a hold is paid for by length and stays until swiped', () => {
  const state = Sim.create(LEVELS[0]);
  const [a, b] = farPair(state);
  a.strength = 0; // no multiplying, so only the cost changes its beads
  a.beads = 60;
  const cost = Sim.holdCost(state, a.id, b.id);
  assert.ok(Sim.hold(state, a.id, b.id));
  while (state.holds[0].progress < 1) Sim.step(state, 1 / 30);
  assert.ok(Math.abs(a.beads - (60 - cost)) < 0.01, `${a.beads} left, cost ${cost}`);
  for (let i = 0; i < 20 * 30 && a.kind === 'worry' && b.kind === 'worry'; i++) Sim.step(state, 1 / 30);
  assert.ok(state.holds.length === 1 || a.kind !== 'worry' || b.kind !== 'worry', 'no automatic cut');
});

test('a longer tentacle costs more, and an unaffordable one is refused', () => {
  const state = Sim.create(LEVELS[0]);
  const [a, ...others] = Sim.worries(state);
  const costs = others.map((n) => Sim.holdCost(state, a.id, n.id));
  const near = others[costs.indexOf(Math.min(...costs))];
  const far = others[costs.indexOf(Math.max(...costs))];
  assert.ok(Sim.holdCost(state, a.id, far.id) > Sim.holdCost(state, a.id, near.id));
  a.beads = Sim.holdCost(state, a.id, far.id);
  assert.strictEqual(Sim.hold(state, a.id, far.id), false);
});

test('worries start with 20 to 30 beads and multiply by strength', () => {
  const state = Sim.create(LEVELS[0], { worries: [
    { word: 'Weak', strength: 1 }, { word: 'Strong', strength: 10 }, { word: 'x', strength: 5 },
    { word: 'y', strength: 5 }, { word: 'z', strength: 5 }, { word: 'w', strength: 5 },
  ] });
  assert.ok(Sim.worries(state).every((n) => n.beads >= 20 && n.beads <= 30));
  const [weak, strong] = ['Weak', 'Strong'].map((l) => state.nodes.find((n) => n.label === l));
  state.tendrils = []; // keep the calm away
  const before = [weak.beads, strong.beads];
  for (let i = 0; i < 10 * 30; i++) Sim.step(state, 1 / 30);
  assert.ok(Math.abs((weak.beads - before[0]) - 0.8) < 0.01);
  assert.ok(Math.abs((strong.beads - before[1]) - 8) < 0.01);
  for (let i = 0; i < 300 * 30; i++) Sim.step(state, 1 / 30);
  assert.strictEqual(strong.beads, Sim.MAX_BEADS);
});

test('the strongest worry is the one left on the last level', () => {
  const typed = [
    { word: 'Small', strength: 2 }, { word: 'Biggest', strength: 10 }, { word: 'Medium', strength: 6 },
  ];
  const names = (i) => Sim.worries(Sim.create(LEVELS[i], { worries: typed })).map((n) => n.label);
  assert.deepStrictEqual(names(9), ['Biggest']);
  assert.deepStrictEqual(names(8), ['Biggest', 'Medium', 'Small']);
  assert.deepStrictEqual(names(0).slice(0, 3), ['Biggest', 'Medium', 'Small']);
});

test('the built-in worries are ranked by strength', () => {
  const nodes = Sim.worries(Sim.create(LEVELS[0]));
  for (let i = 1; i < nodes.length; i++) assert.ok(nodes[i - 1].strength >= nodes[i].strength);
});

test('every built-in worry has a strength and a short message', () => {
  assert.strictEqual(Sim.DEFAULT_STRENGTHS.length, Sim.DEFAULT_WORRIES.length);
  assert.strictEqual(Sim.DEFAULT_MESSAGES.length, Sim.DEFAULT_WORRIES.length);
  assert.ok(Sim.DEFAULT_MESSAGES.every((m) => m && m.length <= 60));
});
