/*
 * Game rules, with no drawing or DOM code, so they can be tested in Node.
 *
 * Every circle holds beads, 100 at most. Worries (red) belong to the player,
 * blue circles to the calm.
 *
 *   A worry starts with 20 to 30 and multiplies by its strength, at half pace
 *   once a calm tentacle reaches it. The calm takes its beads; at 0 it turns blue.
 *   A player's tentacle is paid for by length, then keeps sending a share of the
 *   beads: it feeds a worry, or wears down a blue circle until it is taken back.
 *   The sender goes on multiplying meanwhile. Cutting the tentacle returns
 *   what its length cost.
 *   Blue circles multiply too.
 *
 * Calm always wins. After CALM_PATIENCE seconds it surges: blue circles
 * multiply, and calm tentacles drain, faster and faster without limit. What
 * the player can send is limited, so sooner or later it cannot keep up. The
 * first calm light can never be taken.
 */
(function (root) {
  const MAX_BEADS = 100;
  const START_BEADS = [20, 30];
  const MULTIPLY = 0.08;      // beads per second for each point of strength
  const BEAD_LENGTH = 40;     // a tentacle costs one bead per this distance
  const HOLD_GROW = 260;      // world units per second
  const SEND_SHARE = 0.07;    // share of the sender's beads a tentacle carries each second
  const SEND_MAX = 3;         // but never more than this many beads a second
  const BUSY_MULTIPLY = 0.5;  // a worry the calm is on multiplies at this pace
  const CORE_BEADS = 40;
  const TURNED_BEADS = 10;    // what a circle has just after changing sides
  const CALM_MULTIPLY = 0.5;  // blue beads per second, times the level's drain
  const CALM_PATIENCE = 40;   // seconds before the calm starts to surge
  const CALM_SURGE = 30;      // how quickly the surge builds; smaller is faster
  const TAP_COOLDOWN = 1.5;

  const DEFAULT_WORRIES = [
    'Deadlines', 'Money', 'Sleep', 'Health', 'The future', 'Old mistakes',
    'Unread messages', 'What others think', 'Family', 'Unfinished things',
    'Comparison', 'The news',
  ];
  // Strength of each built-in worry above, strongest first.
  const DEFAULT_STRENGTHS = [8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3];
  const MIDDLE_STRENGTH = 5; // for a worry that was not rated
  // Release message for each built-in worry, in the same order.
  const DEFAULT_MESSAGES = [
    'One step at a time', 'One day at a time', 'Resting still counts',
    'Be kind to yourself', 'It is not here yet', 'You were learning',
    'They can wait', 'That is theirs to carry', 'Care, and still rest',
    'Unfinished is allowed', 'Your pace is yours', 'Look away for a while',
  ];

  function seeded(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Spread points out by keeping the best of many random candidates.
  function place(count, w, h, rand) {
    const points = [];
    for (let i = 0; i < count; i++) {
      let best = null;
      let bestGap = -1;
      for (let k = 0; k < 40; k++) {
        const p = {
          x: w * (0.12 + 0.76 * rand()),
          y: h * (0.15 + 0.5 * rand()),
        };
        const gap = points.reduce((m, q) => Math.min(m, dist(p, q)), Infinity);
        if (gap > bestGap) { best = p; bestGap = gap; }
      }
      points.push(best);
    }
    return points;
  }

  function create(level, options) {
    const opts = options || {};
    const width = opts.width || 1000;
    const height = opts.height || 640;
    const rand = seeded(opts.seed || 1);
    // Worries rank strongest first (ties keep their order). A level with fewer
    // circles drops from the bottom, so the last level holds the strongest. The
    // built-in ones are used only when the player has none, so a worry they
    // removed never comes back.
    const own = (opts.worries || [])
      .map((w) => (typeof w === 'string' ? { word: w } : w))
      .filter((w) => w && w.word)
      .map((w) => ({ word: w.word, strength: w.strength || MIDDLE_STRENGTH }))
      .sort((a, b) => b.strength - a.strength);
    const builtIn = DEFAULT_WORRIES.map((word, i) => ({ word, strength: DEFAULT_STRENGTHS[i] }));
    const chosen = (own.length ? own : builtIn).slice(0, level.worries);

    const core = {
      id: 0, kind: 'calm', core: true, label: '',
      x: width / 2, y: height * 0.82, beads: CORE_BEADS, strength: 0, cooldown: 0,
    };
    const spots = chosen.length === 1
      ? [{ x: width / 2, y: height * 0.3 }]
      : place(chosen.length, width, height, rand);

    const nodes = [core].concat(spots.map((p, i) => {
      const { word, strength } = chosen[i];
      const [low, high] = START_BEADS;
      return {
        id: i + 1, kind: 'worry', core: false, label: word, strength,
        x: p.x, y: p.y, beads: low + Math.floor(rand() * (high - low + 1)), cooldown: 0,
      };
    }));

    const state = {
      level, width, height, nodes,
      tendrils: [], // calm reaching out
      holds: [],    // the player holding on
      time: 0, done: false, events: [],
      // How the player held on, reported after the level.
      heldTime: 0, holdsMade: 0, letGos: 0,
    };
    reachOut(state);
    return state;
  }

  const worries = (state) => state.nodes.filter((n) => n.kind === 'worry');

  // Every idle calm light reaches for the nearest worry.
  function reachOut(state) {
    for (const source of state.nodes) {
      if (source.kind !== 'calm') continue;
      const capacity = source.core ? state.level.reach : 1;
      let used = state.tendrils.filter((t) => t.from === source.id).length;
      while (used < capacity) {
        const mine = new Set(state.tendrils.filter((t) => t.from === source.id).map((t) => t.to));
        const claimed = new Set(state.tendrils.map((t) => t.to));
        let pool = worries(state).filter((n) => !claimed.has(n.id));
        if (!pool.length) pool = worries(state).filter((n) => !mine.has(n.id));
        if (!pool.length) break;
        pool.sort((a, b) => dist(source, a) - dist(source, b));
        state.tendrils.push({ from: source.id, to: pool[0].id, progress: 0 });
        used++;
      }
    }
  }

  // True once a calm tentacle has arrived.
  const reached = (state, id) => state.tendrils.some((t) => t.to === id && t.progress >= 1);

  const holdCost = (state, fromId, toId) =>
    Math.ceil(dist(state.nodes[fromId], state.nodes[toId]) / BEAD_LENGTH);

  // 1 at first; after the calm's patience it climbs ever faster.
  function surge(state) {
    const late = Math.max(0, state.time - CALM_PATIENCE) / CALM_SURGE;
    return 1 + late * late;
  }

  // A worry runs out and turns blue.
  function release(state, node) {
    node.kind = 'calm';
    node.beads = TURNED_BEADS;
    state.tendrils = state.tendrils.filter((t) => t.to !== node.id);
    // Its own tentacle goes. Tentacles aimed at it now work to take it back.
    state.holds = state.holds.filter((h) => h.from !== node.id);
    state.events.push({ type: 'release', node });
    if (!worries(state).length) {
      state.done = true;
      state.tendrils = [];
      state.holds = [];
      state.events.push({ type: 'complete' });
    } else {
      reachOut(state);
    }
  }

  // A blue circle is worn down to nothing and is a worry again.
  function reclaim(state, node) {
    node.kind = 'worry';
    node.beads = TURNED_BEADS;
    state.tendrils = state.tendrils.filter((t) => t.from !== node.id);
    state.events.push({ type: 'reclaim', node });
    reachOut(state);
  }

  function soften(state, node, amount) {
    if (node.kind !== 'worry') return;
    node.beads -= amount;
    if (node.beads > 1e-9) return;
    release(state, node);
  }

  // Beads arriving through a connected tentacle of the player's.
  function send(state, h, dt) {
    const from = state.nodes[h.from];
    const to = state.nodes[h.to];
    // A fuller circle sends faster. As it empties it sends less than it makes, so
    // it settles instead of running dry, and it always keeps its last bead.
    const amount = Math.min(Math.min(SEND_MAX, from.beads * SEND_SHARE) * dt, from.beads - 1);
    if (amount <= 0) return;
    if (to.kind === 'worry') {
      const room = Math.min(amount, MAX_BEADS - to.beads);
      from.beads -= room;
      to.beads += room;
    } else if (to.core) {
      const dent = Math.min(amount, to.beads - 1); // never taken
      from.beads -= dent;
      to.beads -= dent;
    } else {
      from.beads -= amount;
      to.beads -= amount;
      if (to.beads <= 1e-9) reclaim(state, to);
    }
  }

  function step(state, dt) {
    if (state.done) return;
    state.time += dt;
    if (state.holds.length) state.heldTime += dt;
    const strength = surge(state);
    const calmGrowth = state.level.drain * CALM_MULTIPLY * strength;
    for (const n of state.nodes) {
      n.cooldown = Math.max(0, n.cooldown - dt);
      if (n.kind === 'calm') {
        n.beads = Math.min(MAX_BEADS, n.beads + calmGrowth * dt);
      } else {
        const pace = reached(state, n.id) ? BUSY_MULTIPLY : 1;
        n.beads = Math.min(MAX_BEADS, n.beads + n.strength * MULTIPLY * pace * dt);
      }
    }

    for (const h of state.holds.slice()) {
      if (!state.holds.includes(h)) continue;
      if (h.progress >= 1) {
        send(state, h, dt);
        continue;
      }
      // A growing tentacle draws its beads from the worry it starts at.
      const length = dist(state.nodes[h.from], state.nodes[h.to]) || 1;
      const grown = Math.min(1 - h.progress, (dt * HOLD_GROW) / length);
      h.progress += grown;
      soften(state, state.nodes[h.from], h.cost * grown);
    }

    for (const t of state.tendrils.slice()) {
      if (!state.tendrils.includes(t)) continue; // removed earlier this step
      const source = state.nodes[t.from];
      const target = state.nodes[t.to];
      if (t.progress < 1) {
        const length = dist(source, target) || 1;
        const grown = Math.min(1 - t.progress, (dt * state.level.grow) / length);
        t.progress += grown;
        // The calm pays for length too, but is never stopped by the price.
        source.beads = Math.max(1, source.beads - (length / BEAD_LENGTH) * grown);
      } else {
        soften(state, target, state.level.drain * strength * dt);
      }
    }
  }

  // What a worry's tentacle has taken to build so far.
  const paid = (h) => h.cost * h.progress;

  // What a worry can spend on a tentacle: its beads, and those tied up in the
  // tentacle it would replace.
  function budget(state, fromId) {
    const h = state.holds.find((x) => x.from === fromId);
    return state.nodes[fromId].beads + (h ? paid(h) : 0);
  }

  // Takes a tentacle down and gives its beads back to the worry it started at.
  function withdraw(state, h) {
    const from = state.nodes[h.from];
    from.beads = Math.min(MAX_BEADS, from.beads + paid(h));
    state.holds = state.holds.filter((x) => x !== h);
  }

  // Player drags from a worry to another node. It is refused if the
  // worry cannot pay for the length and keep at least one bead.
  function hold(state, fromId, toId) {
    const from = state.nodes[fromId];
    const to = state.nodes[toId];
    if (state.done || !from || !to || from === to || from.kind !== 'worry') return false;
    const cost = holdCost(state, fromId, toId);
    if (budget(state, fromId) < cost + 1) return false;
    const old = state.holds.find((h) => h.from === fromId);
    if (old) withdraw(state, old);
    state.holds.push({ from: fromId, to: toId, progress: 0, cost });
    state.holdsMade++;
    return true;
  }

  // Player swipes through their own tentacle.
  function letGo(state, fromId) {
    const h = state.holds.find((x) => x.from === fromId);
    if (!h) return false;
    withdraw(state, h);
    state.letGos++;
    return true;
  }

  // Player taps a worry: noticing it softens it, most of all on an out-breath.
  function acknowledge(state, id, exhaling) {
    const node = state.nodes[id];
    if (state.done || !node || node.kind !== 'worry' || node.cooldown > 0) return false;
    node.cooldown = TAP_COOLDOWN;
    soften(state, node, exhaling ? 3 : 1);
    return true;
  }

  function takeEvents(state) {
    return state.events.splice(0);
  }

  const Sim = {
    MAX_BEADS, CALM_PATIENCE, START_BEADS, BEAD_LENGTH, DEFAULT_WORRIES, DEFAULT_STRENGTHS, DEFAULT_MESSAGES,
    create, step, hold, holdCost, budget, reached, letGo, acknowledge, surge, worries, takeEvents,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Sim;
  else root.Sim = Sim;
})(this);
