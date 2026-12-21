/* Drawing, input and screens. The rules live in sim.js. */
(function () {
  const $ = (id) => document.getElementById(id);
  const canvas = $('sky');
  const g = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SCREENS = ['intro', 'shared', 'levels', 'level', 'done', 'pause'];
  const RELEASE_LINES = [
    'resting now.', 'not needed this minute.', 'it can wait.',
    'floating away.', 'lighter now.', 'fine to leave unfinished.',
  ];

  let index = 0;          // current level
  let state = null;       // Sim state, null on menu screens before first play
  let playing = false;
  let ownWorries = [];
  let ownMessages = new Map(); // worry -> the player's release message
  let breathClock = 0;
  let breathNow = { label: 'Breathe in', amount: 0, exhaling: false };
  let clock = 0;
  let released = 0;
  let view = { scale: 1, x: 0, y: 0, w: 0, h: 0 };
  let drag = null;
  let ripples = [];
  let soundOn = true;
  let offered = null;     // words and sound that arrived in a link
  let records = {};       // how each level went; kept only while the tab is open
  const flashes = Flashes.create();
  let finishing = null;   // seconds left before the end card may appear
  let surging = false;    // whether the surge has been announced
  let fromLink = false;   // whether the rows came from a share link
  // Usage counts. The game runs the same if the file is blocked.
  const stats = window.Stats ? Stats.start() : { screen() {}, hide() {}, show() {}, worries() {}, enabled: false };

  const motes = Array.from({ length: 60 }, () => ({
    x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.2 + Math.random(),
  }));

  // ---- remembered progress (level numbers only, never worries) ----
  const KEY = 'letgo.visited';
  function visited() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }
  function remember(i) {
    try { localStorage.setItem(KEY, JSON.stringify([...new Set(visited().concat(i))])); } catch (e) { /* private mode */ }
  }

  // ---- screens ----
  function show(name) {
    for (const s of SCREENS) $('screen-' + s).hidden = s !== name;
    const inGame = name === null;
    playing = inGame;
    $('hud').hidden = !(inGame || name === 'pause');
    $('guide').hidden = !inGame;
    $('flash').hidden = !inGame;
    const ofLevel = inGame || ['level', 'done', 'pause'].includes(name);
    stats.screen(name || 'play', ofLevel ? index + 1 : undefined);
    if (name) {
      const screen = $('screen-' + name);
      const button = screen.querySelector('button.primary') || screen.querySelector('button');
      if (button) button.focus({ preventScroll: true });
    }
  }

  function loadLevel(i) {
    index = i;
    const level = LEVELS[i];
    const portrait = window.innerHeight > window.innerWidth;
    state = Sim.create(level, {
      width: portrait ? 640 : 1000,
      height: portrait ? 960 : 640,
      worries: ownWorries,
      seed: 11 + i * 97,
    });
    released = 0;
    breathClock = 0;
    ripples = [];
    drag = null;
    Sound.setRoot(level.root);
    flashes.clear();
    drawFlash(null);
    finishing = null;
    surging = false;
    resize();
    $('level-name').textContent = `${i + 1}. ${level.name}`;
    $('message').textContent = '';
    updateRemaining();
  }

  function openLevel(i) {
    loadLevel(i);
    const level = LEVELS[i];
    $('card-step').textContent = `Level ${i + 1} of ${LEVELS.length}`;
    $('card-name').textContent = level.name;
    $('card-line').textContent = level.line;
    show('level');
  }

  function finishLevel() {
    const level = LEVELS[index];
    const last = index === LEVELS.length - 1;
    remember(index);
    $('done-step').textContent = `Level ${index + 1} of ${LEVELS.length}`;
    $('done-title').textContent = last ? 'Stillness' : 'Released';
    $('done-line').textContent = level.done;
    $('done-list').textContent = 'Set down: ' + state.nodes.slice(1).map((n) => n.label).join(' · ');
    $('btn-next').textContent = last ? 'Begin again' : 'Next';
    report(index);
    // Let the last bloom and every message be seen before the card arrives.
    finishing = 2.5;
  }

  // A large message that sharpens into view and then dissolves.
  function drawFlash(flash) {
    const box = $('flash');
    box.style.opacity = flash ? flash.opacity : 0;
    if (!flash) return;
    const title = $('flash-title');
    if (title.textContent !== flash.item.title || $('flash-line').textContent !== flash.item.line) {
      title.textContent = flash.item.title;
      $('flash-line').textContent = flash.item.line;
    }
    const away = still ? 0 : 1 - flash.opacity;
    const words = $('flash-words');
    words.style.filter = `blur(${away * 10}px)`;
    words.style.transform = `scale(${1 + (flash.leaving ? 0.08 : -0.05) * away})`;
  }

  // Record how the level went, then draw it beside the earlier ones.
  function report(i) {
    records[i] = {
      held: state.time ? state.heldTime / state.time : 0,
      holds: state.holdsMade,
      letGos: state.letGos,
    };
    Progress.render($('progress'), records, i, LEVELS.map((l) => l.name));
  }

  function updateRemaining() {
    const n = Sim.worries(state).length;
    const left = n === 0 ? 'all quiet' : n === 1 ? '1 worry left' : `${n} worries left`;
    const surge = Sim.surge(state);
    const text = n && surge >= 1.1 ? `${left} · calm ×${surge.toFixed(1)}` : left;
    if ($('remaining').textContent !== text) $('remaining').textContent = text;
  }

  function buildLevelList() {
    const list = $('level-list');
    const seen = visited();
    list.textContent = '';
    LEVELS.forEach((level, i) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${i + 1}. ${level.name}`;
      if (seen.includes(i)) {
        button.className = 'visited';
        button.setAttribute('aria-label', `${button.textContent}, completed`);
      }
      button.addEventListener('click', () => { begin(); openLevel(i); });
      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function begin() {
    const typed = readRows();
    if (window.Stats) {
      stats.worries({
        ...Stats.summarise(typed, builtIn()),
        from_link: fromLink,
        has_sound: Boolean(Share.cleanAudio($('audio-url').value)),
      });
    }
    const entries = Share.cleanEntries(typed);
    ownWorries = entries;
    ownMessages = new Map((entries.length ? entries : builtIn())
      .filter((e) => e.message).map((e) => [e.word, e.message]));
    Sound.start();
    startSound();
  }

  // ---- the worry and message fields ----
  const rows = () => Array.from($('entries').children);

  function readRows() {
    return rows().map((row) => {
      const [word, message] = row.querySelectorAll('input');
      const { origin } = row.dataset; // which built-in worry the row started as
      return {
        word: word.value,
        message: message.value,
        strength: Number(row.querySelector('select').value),
        origin: origin === undefined ? undefined : Number(origin),
      };
    });
  }

  function field(className, maxLength, placeholder, value) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = className;
    input.maxLength = maxLength;
    input.placeholder = placeholder;
    input.value = value;
    input.autocomplete = 'off';
    return input;
  }

  function addRow(entry = { word: '', message: '', strength: 5 }) {
    if (rows().length >= Share.MAX_WORDS) return null;
    const row = document.createElement('div');
    row.className = 'entry';
    if (entry.origin !== undefined) row.dataset.origin = entry.origin;
    const word = field('word', 32, 'Your worry', entry.word);
    const message = field('note', Share.MAX_MESSAGE, 'Release message', entry.message);
    const strength = document.createElement('select');
    for (let n = 1; n <= 10; n++) strength.add(new Option(String(n), String(n)));
    strength.value = String(entry.strength || 5);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      row.remove();
      if (!rows().length) addRow();
      numberRows();
      rows()[0].querySelector('input').focus();
    });
    word.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') message.focus();
    });
    // Enter on a message moves to the next worry, adding one if needed.
    message.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = row.nextElementSibling || addRow();
      if (next) next.querySelector('input').focus();
    });
    row.append(word, message, strength, remove);
    $('entries').appendChild(row);
    numberRows();
    return row;
  }

  // Labels for screen readers, and the add button's limit.
  function numberRows() {
    rows().forEach((row, i) => {
      const [word, message] = row.querySelectorAll('input');
      word.setAttribute('aria-label', `Worry ${i + 1}`);
      message.setAttribute('aria-label', `Message when worry ${i + 1} is released`);
      row.querySelector('select').setAttribute('aria-label', `Strength of worry ${i + 1}, 1 to 10`);
      row.querySelector('button').setAttribute('aria-label', `Remove worry ${i + 1}`);
    });
    $('btn-add').hidden = rows().length >= Share.MAX_WORDS;
  }

  const builtIn = () => Sim.DEFAULT_WORRIES.map(
    (word, i) => ({ word, message: Sim.DEFAULT_MESSAGES[i], strength: Sim.DEFAULT_STRENGTHS[i], origin: i }));

  // With nothing to show, the rows start with the built-in worries.
  function fillRows(entries) {
    $('entries').textContent = '';
    (entries.length ? entries : builtIn()).forEach((entry) => addRow(entry));
  }

  function startSound() {
    const typed = $('audio-url').value.trim();
    const url = Share.cleanAudio(typed);
    const warn = (text) => {
      $('card-sound').textContent = text;
      $('message').textContent = text;
    };
    $('card-sound').textContent = typed && !url ? 'The sound link must start with https://, so the built-in sound is playing.' : '';
    Sound.setTrack(url, () => warn('That sound link would not play, so the built-in sound is playing.'));
  }

  // ---- sharing ----
  async function copyLink() {
    const words = Share.cleanEntries(readRows());
    const typed = $('audio-url').value.trim();
    const audio = Share.cleanAudio(typed);
    const status = $('share-status');
    const box = $('share-link');
    box.hidden = true;
    if (typed && !audio) { status.textContent = 'The sound link must start with https://'; return; }
    if (!words.length && !audio) { status.textContent = 'Add some words or a sound link first.'; return; }
    const link = Share.makeLink(window.location.href, words, audio);
    const local = window.location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    const note = local ? ' It only works on this computer until the game is online.' : '';
    box.value = link;
    box.hidden = false;
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Link copied.' + note;
    } catch (e) {
      box.select();
      status.textContent = 'Copy the link below.' + note;
    }
  }

  // A shared link is shown first, so the person can say no.
  function offerShared() {
    offered = Share.read(window.location.hash);
    if (!offered) return false;
    const list = $('shared-words');
    list.textContent = '';
    for (const entry of offered.entries) {
      const item = document.createElement('li');
      const name = `${entry.word} (strength ${entry.strength})`;
      item.textContent = entry.message ? `${name} → “${entry.message}”` : name;
      list.appendChild(item);
    }
    $('shared-sound').textContent = offered.audio
      ? `Comes with sound from ${new URL(offered.audio).hostname}. Playing it contacts that site.`
      : '';
    show('shared');
    return true;
  }

  function forgetLink() {
    offered = null;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  // ---- breathing ----
  function breathAt(t, [inhale, hold, exhale, rest]) {
    let p = t % (inhale + hold + exhale + rest);
    const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
    if (p < inhale) return { label: 'Breathe in', amount: ease(p / inhale), exhaling: false };
    p -= inhale;
    if (p < hold) return { label: 'Hold gently', amount: 1, exhaling: false };
    p -= hold;
    if (p < exhale) return { label: 'Breathe out', amount: 1 - ease(p / exhale), exhaling: true };
    return { label: 'Rest', amount: 0, exhaling: true };
  }

  // ---- geometry ----
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ww = state ? state.width : 1000;
    const wh = state ? state.height : 640;
    const top = 56;
    const bottom = 70;
    const scale = Math.min(w / ww, Math.max(100, h - top - bottom) / wh);
    view = { scale, dpr, w, h, x: (w - ww * scale) / 2, y: top + (h - top - bottom - wh * scale) / 2 };
  }

  function toWorld(e) {
    return { x: (e.clientX - view.x) / view.scale, y: (e.clientY - view.y) / view.scale };
  }

  // Where a node is drawn: worries tremble, more in the early levels.
  function spot(node) {
    if (still) return { x: node.x, y: node.y };
    const j = node.kind === 'worry' ? state.level.jitter : 0.05;
    const speed = 0.4 + j * 3;
    const reach = 3 + j * 9;
    return {
      x: node.x + Math.sin(clock * speed + node.id * 1.7) * reach,
      y: node.y + Math.cos(clock * speed * 0.8 + node.id * 2.9) * reach,
    };
  }

  const radius = (node) => (node.core ? 36 : node.kind === 'calm' ? 18 + node.beads * 0.22 : 20 + node.beads * 0.3);

  function nodeAt(p) {
    return state.nodes.find((n) => {
      const s = spot(n);
      return Math.hypot(p.x - s.x, p.y - s.y) <= Math.max(radius(n) + 10, 24 / view.scale);
    });
  }

  // A smooth curve from a towards b with a slow ripple; both full ends stay put.
  function curve(a, b, bend, progress, phase = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = (a.x + b.x) / 2 + nx * bend;
    const cy = (a.y + b.y) / 2 + ny * bend;
    const sway = still ? 0 : 3 + state.level.jitter * 5;
    const points = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * progress;
      const u = 1 - t;
      const wave = Math.sin(t * 8 - clock * 1.4 + phase) * sway * Math.sin(Math.PI * t);
      points.push({
        x: u * u * a.x + 2 * u * t * cx + t * t * b.x + nx * wave,
        y: u * u * a.y + 2 * u * t * cy + t * t * b.y + ny * wave,
      });
    }
    return points;
  }

  const calmCurve = (t) => curve(
    spot(state.nodes[t.from]), spot(state.nodes[t.to]), 40 * (t.from % 2 ? 1 : -1), t.progress, t.to);
  const holdCurve = (h) => curve(
    spot(state.nodes[h.from]), spot(state.nodes[h.to]), -46, h.progress, h.from);

  function crosses(p1, p2, p3, p4) {
    const side = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    return side(p1, p2, p3) * side(p1, p2, p4) < 0 && side(p3, p4, p1) * side(p3, p4, p2) < 0;
  }

  // ---- input ----
  canvas.addEventListener('pointerdown', (e) => {
    if (!playing || !state) return;
    canvas.setPointerCapture(e.pointerId);
    const p = toWorld(e);
    const node = nodeAt(p);
    drag = { from: node ? node.id : null, start: p, at: p, moved: false };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drag || !playing) return;
    const p = toWorld(e);
    if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) * view.scale > 10) drag.moved = true;
    if (drag.from === null) {
      for (const h of state.holds.slice()) {
        const pts = holdCurve(h);
        if (pts.some((q, i) => i && crosses(drag.at, p, pts[i - 1], q))) {
          if (Sim.letGo(state, h.from)) say('You let go. Its beads come back.');
        }
      }
    }
    drag.at = p;
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!drag || !playing) { drag = null; return; }
    const target = nodeAt(toWorld(e));
    if (drag.from !== null) {
      if (!drag.moved) soften(drag.from);
      else if (target && target.id !== drag.from) {
        if (Sim.hold(state, drag.from, target.id)) {
          say(state.nodes[target.id].kind === 'calm'
            ? 'Reaching back for it. That is okay to try.'
            : 'Holding on. It stays until you swipe it away.');
        } else if (state.nodes[drag.from].kind === 'worry') {
          say(`Not enough beads to reach that far. It costs ${Sim.holdCost(state, drag.from, target.id)}.`);
        }
      }
    }
    drag = null;
  });

  canvas.addEventListener('pointercancel', () => { drag = null; });

  function soften(id) {
    const node = state.nodes[id];
    if (!Sim.acknowledge(state, id, breathNow.exhaling)) return;
    const s = spot(node);
    ripples.push({ x: s.x, y: s.y, r: radius(node), age: 0 });
    if (node.kind === 'worry') {
      say(breathNow.exhaling ? `${node.label}. Noticed, and softened.` : `${node.label}. Try again as you breathe out.`);
    }
  }

  function say(text) {
    $('message').textContent = text;
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && playing) show('pause');
    if (e.code !== 'Space' || !playing || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    const heaviest = Sim.worries(state).filter((n) => n.cooldown === 0).sort((a, b) => b.beads - a.beads)[0];
    if (heaviest) soften(heaviest.id);
  });

  window.addEventListener('resize', resize);
  window.addEventListener('hashchange', offerShared);
  document.addEventListener('visibilitychange', () => {
    // Before pausing, so that the time played is counted as play.
    if (document.hidden) stats.hide(); else stats.show();
    if (document.hidden && playing && !state.done) show('pause');
    Sound.suspend(document.hidden);
  });

  $('btn-begin').addEventListener('click', () => { begin(); openLevel(0); });
  $('btn-choose').addEventListener('click', () => { buildLevelList(); show('levels'); });
  $('btn-back').addEventListener('click', () => show('intro'));
  $('btn-share').addEventListener('click', copyLink);
  $('btn-add').addEventListener('click', () => {
    const row = addRow();
    if (row) row.querySelector('input').focus();
  });
  $('btn-accept').addEventListener('click', () => {
    fillRows(offered.entries);
    $('audio-url').value = offered.audio;
    fromLink = true;
    forgetLink();
    begin();
    openLevel(0);
  });
  $('btn-decline').addEventListener('click', () => { forgetLink(); show('intro'); });
  $('btn-start').addEventListener('click', () => { Sound.start(); show(null); document.activeElement.blur(); });
  $('btn-levels').addEventListener('click', () => { buildLevelList(); show('levels'); });
  $('btn-pause').addEventListener('click', () => { if (playing) show('pause'); });
  // Leaves the level for the first screen, where the worries can be edited.
  for (const button of document.querySelectorAll('.to-menu')) {
    button.addEventListener('click', () => show('intro'));
  }
  $('btn-resume').addEventListener('click', () => { show(null); document.activeElement.blur(); });
  $('btn-again').addEventListener('click', () => openLevel(index));
  $('btn-next').addEventListener('click', () => {
    if (index === LEVELS.length - 1) show('intro');
    else openLevel(index + 1);
  });
  $('btn-sound').addEventListener('click', () => {
    soundOn = !soundOn;
    Sound.start();
    Sound.setEnabled(soundOn);
    $('btn-sound').textContent = soundOn ? 'Sound on' : 'Sound off';
    $('btn-sound').setAttribute('aria-pressed', String(soundOn));
  });

  // ---- drawing ----
  function glow(x, y, r, color, alpha) {
    const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r * 2.2);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'transparent');
    g.globalAlpha = alpha;
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r * 2.2, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }

  // Tentacles are drawn thicker on small screens so they stay readable.
  const thickness = () => Math.max(1, 0.75 / view.scale);

  // Unit normal of the path at point i.
  function normal(points, i) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  }

  // Outline of a tapered tube with a rounded tip.
  function outline(points, width) {
    const last = points.length - 1;
    const half = (i) => (width / 2) * (1 - 0.45 * (i / last));
    const side = (i, sign) => {
      const n = normal(points, i);
      return { x: points[i].x + n.x * half(i) * sign, y: points[i].y + n.y * half(i) * sign };
    };
    g.beginPath();
    points.forEach((_, i) => {
      const q = side(i, 1);
      if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y);
    });
    const tip = points[last];
    const n = normal(points, last);
    const angle = Math.atan2(n.y, n.x);
    g.arc(tip.x, tip.y, half(last), angle, angle - Math.PI, true);
    for (let i = last; i >= 0; i--) {
      const q = side(i, -1);
      g.lineTo(q.x, q.y);
    }
    g.closePath();
  }

  // A see-through living tube: soft halo, faint body, clear skin.
  function tentacle(points, color, alpha = 1) {
    const width = 21 * thickness();
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineJoin = 'round';
    g.globalAlpha = 0.12 * alpha;
    outline(points, width * 1.8);
    g.fill();
    g.globalAlpha = 0.28 * alpha;
    outline(points, width);
    g.fill();
    g.globalAlpha = 0.85 * alpha;
    g.lineWidth = 1.5 * thickness();
    g.stroke();
    g.globalAlpha = 1;
  }

  // Drops travelling inside a tentacle. travelled is how far the stream has
  // moved. Drops are placed by distance from
  // the root, so a growing or swaying tentacle does not shuffle them.
  function drops(points, { color, rim, travelled, alpha = 1 }) {
    const lengths = [0];
    for (let i = 1; i < points.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    }
    const total = lengths[lengths.length - 1];
    const size = thickness();
    const spacing = 60;
    const first = ((travelled % spacing) + spacing) % spacing;
    for (let along = first; along < total; along += spacing) {
      const u = along / total;
      let i = 1;
      while (i < points.length - 1 && lengths[i] < along) i++;
      const f = (along - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      const x = points[i - 1].x + (points[i].x - points[i - 1].x) * f;
      const y = points[i - 1].y + (points[i].y - points[i - 1].y) * f;
      const r = 5.6 * size * (1 - 0.25 * u);
      // Drops swell in and out of view at the ends instead of popping.
      const fade = alpha * Math.min(1, Math.min(along, total - along) / 25);
      g.fillStyle = color;
      g.globalAlpha = 0.3 * fade;
      g.beginPath();
      g.arc(x, y, r * 2, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = fade;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rim;
      g.lineWidth = 1.2 * size;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function draw(dt) {
    const level = LEVELS[index];
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, view.h);
    sky.addColorStop(0, level.sky[0]);
    sky.addColorStop(1, level.sky[1]);
    g.fillStyle = sky;
    g.fillRect(0, 0, view.w, view.h);

    g.fillStyle = '#ffffff';
    for (const m of motes) {
      if (!still) m.y = (m.y + dt * m.v * (0.004 + level.jitter * 0.03)) % 1;
      g.globalAlpha = 0.12 + 0.1 * Math.sin(clock * 0.5 + m.x * 20);
      g.beginPath();
      g.arc(m.x * view.w, m.y * view.h, m.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    if (!state) return;

    g.translate(view.x, view.y);
    g.scale(view.scale, view.scale);

    const step = still || !$('screen-pause').hidden ? 0 : dt;
    for (const t of state.tendrils) {
      const points = calmCurve(t);
      tentacle(points, level.calm);
      // Light goes out from the calm.
      t.flow = (t.flow || 0) + step * 55 * Math.min(3, Sim.surge(state)); // faster as calm surges
      drops(points, { color: '#ffffff', rim: level.calm, travelled: t.flow });
    }

    for (const h of state.holds) {
      const points = holdCurve(h);
      tentacle(points, level.worry);
      h.flow = (h.flow || 0) + step * 45;
      drops(points, { color: level.worry, rim: '#ffffff', travelled: h.flow });
    }

    if (drag && drag.moved && drag.from !== null) {
      const from = state.nodes[drag.from];
      tentacle(curve(spot(from), drag.at, 0, 1), level.worry, 0.6);
      if (from.kind === 'worry') {
        // What this length would cost; crossed out if the worry cannot pay.
        const cost = Math.ceil(Math.hypot(drag.at.x - from.x, drag.at.y - from.y) / Sim.BEAD_LENGTH);
        const text = Sim.budget(state, drag.from) < cost + 1 ? `✕ ${cost} beads` : `${cost} beads`;
        g.font = `600 ${Math.max(18, 13 / view.scale)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'bottom';
        g.fillStyle = '#ffffff';
        g.fillText(text, drag.at.x, drag.at.y - 26);
      }
    }

    const labelSize = Math.max(17, 12 / view.scale);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.font = `${labelSize}px system-ui, sans-serif`;

    for (const node of state.nodes) {
      const s = spot(node);
      const r = radius(node);
      if (node.core) {
        // The ring around the first light is the breathing guide.
        g.strokeStyle = level.calm;
        g.globalAlpha = 0.5;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(s.x, s.y, r + 10 + 40 * breathNow.amount, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
      const color = node.kind === 'calm' ? level.calm : level.worry;
      glow(s.x, s.y, r, color, 0.45);
      g.fillStyle = color;
      g.globalAlpha = node.kind === 'calm' ? 0.95 : 0.55 + 0.4 * Math.min(1, node.beads / 30);
      g.beginPath();
      g.arc(s.x, s.y, r, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      if (!node.core || node.kind === 'calm') {
        // The beads inside, dark on blue and light on red.
        const left = String(Math.max(1, Math.ceil(node.beads)));
        g.font = `600 ${Math.max(20, 14 / view.scale)}px system-ui, sans-serif`;
        g.textBaseline = 'middle';
        g.lineWidth = 3;
        const calm = node.kind === 'calm';
        g.strokeStyle = calm ? 'rgba(255, 255, 255, 0.7)' : 'rgba(20, 12, 30, 0.75)';
        g.strokeText(left, s.x, s.y);
        g.fillStyle = calm ? '#0c2230' : '#ffffff';
        g.fillText(left, s.x, s.y);
        g.font = `${labelSize}px system-ui, sans-serif`;
        g.textBaseline = 'top';

        // A blue circle keeps its name, faintly, so you know what you are reaching for.
        g.globalAlpha = calm ? 0.55 : 1;
        const half = g.measureText(node.label).width / 2;
        const x = Math.min(state.width - half, Math.max(half, s.x));
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.fillText(node.label, x + 1, s.y + r + 7);
        g.fillStyle = '#f4f7f6';
        g.fillText(node.label, x, s.y + r + 6);
        g.globalAlpha = 1;
      }
    }

    for (const ripple of ripples) {
      ripple.age += dt;
      g.strokeStyle = level.calm;
      g.lineWidth = 2;
      g.globalAlpha = Math.max(0, 1 - ripple.age / 2.5);
      g.beginPath();
      g.arc(ripple.x, ripple.y, ripple.r + ripple.age * 45, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    ripples = ripples.filter((r) => r.age < 2.5);
  }

  // ---- loop ----
  let previous = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (!(state && !$('screen-pause').hidden)) clock += dt;

    if (playing && state) {
      breathClock += dt;
      breathNow = breathAt(breathClock, state.level.breath);
      $('breath').textContent = breathNow.label;
      Sound.breathe(breathNow.amount);
      Sim.step(state, dt);
    }

    if (state) {
      for (const event of Sim.takeEvents(state)) {
        if (event.type === 'release') {
          const s = spot(event.node);
          ripples.push({ x: s.x, y: s.y, r: 18, age: 0 });
          Sound.chime(released);
          const title = event.node.label;
          const line = ownMessages.get(title) || RELEASE_LINES[released % RELEASE_LINES.length];
          flashes.add({ title, line });
          released++;
          updateRemaining();
        } else if (event.type === 'reclaim') {
          say(`${event.node.label}: yours again, for now.`);
          updateRemaining();
        } else if (event.type === 'complete') {
          finishLevel();
        }
      }
    }

    if (playing && state) {
      updateRemaining();
      if (!surging && !state.done && Sim.surge(state) >= 1.1) {
        surging = true;
        say('The calm is gathering. You do not have to keep up.');
      }
      drawFlash(flashes.tick(dt));
      if (finishing !== null) {
        finishing -= dt;
        if (finishing <= 0 && !flashes.busy()) {
          finishing = null;
          show('done');
        }
      }
    }

    draw(dt);
    requestAnimationFrame(frame);
  }

  resize();
  $('stats-note').hidden = !stats.enabled;
  fillRows([]);
  if (!offerShared()) show('intro');
  requestAnimationFrame(frame);
})();
