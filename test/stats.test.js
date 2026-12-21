const test = require('node:test');
const assert = require('node:assert');
const Stats = require('../js/stats.js');

const builtIn = [
  { word: 'Money', message: 'Enough for now.', strength: 8 },
  { word: 'Work', message: 'It can wait.', strength: 7 },
  { word: 'Sleep', message: 'Rest comes.', strength: 6 },
  { word: 'Health', message: 'One breath.', strength: 5 },
];
const row = (i, change) => ({ ...builtIn[i], origin: i, ...change });

test('the worry list is reduced to numbers, with no text', () => {
  const counts = Stats.summarise([
    row(0),
    row(1, { strength: 2 }),
    row(2, { word: 'My secret', message: 'private words' }),
    { word: 'Another secret', message: '', strength: 9 },
    { word: '   ', message: '', strength: 5 },
  ], builtIn);
  assert.deepStrictEqual(counts, {
    kept: 1, tweaked: 1, renamed: 1, added: 1, removed: 1, own_messages: 1, strengths: [8, 2, 6, 9],
  });
  assert.doesNotMatch(JSON.stringify(counts), /secret|private/);
});

function tracker(visible = true) {
  const sent = [];
  let time = 0;
  const stats = Stats.create({ send: (event, p) => sent.push([event, p]), now: () => time, visible });
  return { stats, sent, wait: (seconds) => { time += seconds * 1000; } };
}

test('each screen is timed, and time out of view is left out', () => {
  const { stats, sent, wait } = tracker();
  stats.screen('intro');
  wait(12);
  stats.screen('play', 3);
  wait(20);
  stats.hide();
  stats.screen('pause', 3); // the game pauses itself when the tab is hidden
  wait(600);
  stats.show();
  wait(4);
  stats.screen('intro');
  assert.deepStrictEqual(sent, [
    ['screen_time', { screen: 'intro', seconds: 12 }],
    ['screen_time', { screen: 'play', level: 3, seconds: 20 }],
    ['screen_time', { screen: 'pause', level: 3, seconds: 4 }],
  ]);
});

test('the same worry list is not sent twice running', () => {
  const { stats, sent } = tracker();
  stats.worries({ kept: 12 });
  stats.worries({ kept: 12 });
  stats.worries({ kept: 11 });
  assert.strictEqual(sent.length, 2);
});

test('nothing is sent without a token, or from this computer', () => {
  assert.strictEqual(Stats.enabledOn('someone.github.io', 'YOUR_PROJECT_TOKEN'), false);
  assert.strictEqual(Stats.enabledOn('localhost', 'phc_x'), false);
  assert.strictEqual(Stats.enabledOn('', 'phc_x'), false);
  assert.strictEqual(Stats.enabledOn('someone.github.io', 'phc_x'), true);
});
