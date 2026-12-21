/*
 * The ten levels. Each one is gentler than the one before: fewer worries,
 * slower movement, longer exhales, cooler and quieter colours.
 *
 *   worries  number of worry nodes
 *   drain    beads per second one calm tendril takes away
 *   grow     tendril growth in world units per second
 *   reach    tendrils the first calm light can send at once
 *   jitter   how restless the worries look
 *   breath   [in, hold, out, rest] seconds
 *   sky      background gradient, top then bottom
 */
(function (root) {
  const LEVELS = [
    { name: 'Storm', line: 'It is loud in here. You do not have to fix it all.',
      done: 'The storm passed without you having to beat it.',
      worries: 12, drain: 2.4, grow: 150, reach: 2, jitter: 1.0,
      breath: [3, 0, 3, 0], sky: ['#2a1c2e', '#4a2a33'], worry: '#e0705f', calm: '#8fd0c4', root: 98 },
    { name: 'Downpour', line: 'Let it rain. You are allowed to stay still.',
      done: 'Every drop reaches the ground eventually.',
      worries: 11, drain: 2.3, grow: 135, reach: 2, jitter: 0.85,
      breath: [3, 0, 4, 0], sky: ['#211f36', '#3b3350'], worry: '#d8806f', calm: '#8ecdd0', root: 98 },
    { name: 'Wind', line: 'Thoughts move. Watch them move.',
      done: 'You noticed them, and they drifted.',
      worries: 9, drain: 2.1, grow: 120, reach: 2, jitter: 0.7,
      breath: [4, 0, 4, 0], sky: ['#1b2840', '#35465c'], worry: '#d29172', calm: '#9ad4cf', root: 104 },
    { name: 'Drizzle', line: 'Softer now. Unclench your jaw.',
      done: 'Softer than when you started.',
      worries: 8, drain: 2.0, grow: 105, reach: 2, jitter: 0.55,
      breath: [4, 1, 5, 0], sky: ['#162e3f', '#2f5259'], worry: '#cf9f7a', calm: '#a3dbc9', root: 110 },
    { name: 'Tide', line: 'In and out, like water. Drop your shoulders.',
      done: 'The tide took some of it with it.',
      worries: 7, drain: 1.9, grow: 90, reach: 1, jitter: 0.42,
      breath: [4, 2, 5, 0], sky: ['#0f2d40', '#1f5660'], worry: '#ccab84', calm: '#a7e0d6', root: 110 },
    { name: 'Shore', line: 'Nothing to chase. Let it come to you.',
      done: 'You waited, and that was enough.',
      worries: 6, drain: 1.8, grow: 80, reach: 1, jitter: 0.32,
      breath: [4, 2, 6, 0], sky: ['#14313a', '#3d625c'], worry: '#d3b98e', calm: '#b8e6cf', root: 116 },
    { name: 'Meadow', line: 'Notice one thing you can feel right now.',
      done: 'This moment had room in it all along.',
      worries: 5, drain: 1.65, grow: 68, reach: 1, jitter: 0.22,
      breath: [4, 3, 6, 1], sky: ['#17322e', '#4a6a4e'], worry: '#d8c797', calm: '#cdeac0', root: 123 },
    { name: 'Lantern', line: 'A small warm light is plenty.',
      done: 'Small light, long reach.',
      worries: 4, drain: 1.5, grow: 56, reach: 1, jitter: 0.14,
      breath: [4, 4, 7, 1], sky: ['#1a1a33', '#4b3b52'], worry: '#e0c39a', calm: '#f2dfb0', root: 98 },
    { name: 'Moonlight', line: 'Let your breath get long and lazy.',
      done: 'Quiet suits you.',
      worries: 3, drain: 1.3, grow: 46, reach: 1, jitter: 0.07,
      breath: [4, 6, 8, 1], sky: ['#080d24', '#1d2b52'], worry: '#c9c2d6', calm: '#cfe0ff', root: 87 },
    { name: 'Stillness', line: 'Only one thing left. There is no hurry at all.',
      done: 'Nothing left to hold. Rest here as long as you like.',
      worries: 1, drain: 0.5, grow: 34, reach: 1, jitter: 0.02,
      breath: [4, 7, 8, 2], sky: ['#050a16', '#14293a'], worry: '#bcd0d8', calm: '#e4f4f0', root: 82 },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.LEVELS = LEVELS;
})(this);
