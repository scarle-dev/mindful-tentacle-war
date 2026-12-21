const test = require('node:test');
const assert = require('node:assert');
const LEVELS = require('../js/levels.js');
const Sim = require('../js/sim.js');
const Share = require('../js/share.js');
const Progress = require('../js/progress.js');

test('words and sound survive the round trip through a link', () => {
  const words = ['Rent & bills | One month at a time', 'Exam #2', 'Caf\u00e9 \u2615', 'a=b + c | 1 | 2'];
  const audio = 'https://example.com/rain.mp3?raw=1&x=2';
  const link = Share.makeLink('https://me.github.io/letgo/#old', words, audio);
  assert.ok(link.startsWith('https://me.github.io/letgo/#'));
  const got = Share.read(new URL(link).hash);
  assert.strictEqual(got.audio, audio);
  assert.deepStrictEqual(got.entries.map(Share.toLine), words);
  assert.deepStrictEqual(got.entries[0], { word: 'Rent & bills', message: 'One month at a time', strength: 5 });
  assert.deepStrictEqual(got.entries[1], { word: 'Exam #2', message: '', strength: 5 });
});

test('links are limited and cleaned', () => {
  const many = Array.from({ length: 40 }, (_, i) => `worry ${i} ${'x'.repeat(80)}`);
  const entries = Share.cleanEntries(many.map((w) => `${w}|${'y'.repeat(200)}`));
  assert.strictEqual(entries.length, Share.MAX_WORDS);
  assert.ok(entries.every((e) => e.word.length <= 32 && e.message.length <= Share.MAX_MESSAGE));
  assert.deepStrictEqual(
    Share.cleanEntries('  a\u202eb | h\u0007i \n\n ab\n\u0007\n | no worry'),
    [{ word: 'ab', message: 'hi', strength: 5 }]);
  assert.strictEqual(Share.read(''), null);
  assert.strictEqual(Share.read('#something=else'), null);
});

test('only https sound addresses are accepted', () => {
  for (const bad of ['http://a.com/x.mp3', 'javascript:alert(1)', 'data:audio/mp3;base64,AA', 'file:///c.mp3', 'https://u:p@a.com/x.mp3', 'rain.mp3']) {
    assert.strictEqual(Share.cleanAudio(bad), '', bad);
  }
  assert.strictEqual(Share.cleanAudio(' https://a.com/x.mp3 '), 'https://a.com/x.mp3');
});

test('the game counts time spent holding on', () => {
  const state = Sim.create(LEVELS[0]);
  const [a, b] = Sim.worries(state).slice(-2);
  Sim.hold(state, a.id, b.id);
  for (let i = 0; i < 5 * 30; i++) Sim.step(state, 1 / 30);
  assert.ok(Math.abs(state.heldTime - 5) < 0.2, `held ${state.heldTime}`);
  assert.strictEqual(state.holdsMade, 1);
  assert.strictEqual(state.letGos, 0);
});

const record = (held) => ({ held, holds: 0, letGos: 0 });

test('summaries report falls and rises honestly', () => {
  const [down] = Progress.summarise({ 0: record(0.4), 1: record(0.1) }, 1);
  assert.match(down, /40% on level 1, 10% now\. You are holding on less/);
  const [up] = Progress.summarise({ 0: record(0.1), 1: record(0.5) }, 1);
  assert.match(up, /held on more/);
});

test('a first level has nothing to compare with', () => {
  assert.deepStrictEqual(Progress.summarise({ 0: record(0) }, 0), ['You did not hold on at all this level.']);
});

test('pairs from the two fields travel through a link intact', () => {
  const typed = [
    { word: 'Rent', message: 'One | month', strength: 9 },
    { word: 'a|b', message: '', strength: 99 },
    { word: '   ', message: 'no worry, so dropped' },
  ];
  const link = Share.makeLink('https://example.com/', typed, '');
  assert.deepStrictEqual(Share.read(new URL(link).hash).entries, [
    { word: 'Rent', message: 'One | month', strength: 9 },
    { word: 'a/b', message: '', strength: 5 },
  ]);
});
