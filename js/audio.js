/* Built-in sound is synthesised in the browser. A player can swap in a linked file. */
(function (root) {
  let ctx = null;
  let master = null;
  let drones = [];
  let waves = null;
  let ambient = null;   // the built-in drone and waves
  let track = null;     // the player's own sound, if any
  let enabled = true;
  let rootNote = 98;

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.8 : 0;
    master.connect(ctx.destination);
    ambient = ctx.createGain();
    ambient.gain.value = 1;
    ambient.connect(master);

    drones = [1, 1.5, 2.01].map((ratio, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = rootNote * ratio;
      gain.gain.value = [0.07, 0.035, 0.018][i];
      osc.connect(gain).connect(ambient);
      osc.start();
      return { osc, ratio };
    });

    // Ocean-like noise that swells with the breath.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    waves = ctx.createGain();
    waves.gain.value = 0.03;
    noise.connect(filter).connect(waves).connect(ambient);
    noise.start();
  }

  function quieten(on) {
    if (ambient) ambient.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.8);
  }

  // Play an audio file from a web address in place of the built-in sound.
  // Call from a tap or click. An empty address goes back to the built-in one.
  // It is a plain media element, so the host needs no special permissions.
  function setTrack(url, onFail) {
    if (track && track.dataset.url === url) {
      if (enabled) track.play().catch(() => {});
      return;
    }
    if (track) { track.pause(); track.removeAttribute('src'); track = null; }
    quieten(false);
    if (!url) return;
    const audio = new Audio();
    audio.dataset.url = url;
    audio.loop = true;
    audio.volume = 0.5;
    audio.muted = !enabled;
    let failed = false;
    const fail = () => {
      if (failed || track !== audio) return;
      failed = true;
      track = null;
      quieten(false);
      onFail();
    };
    audio.addEventListener('error', fail);
    audio.addEventListener('playing', () => { if (track === audio) quieten(true); });
    track = audio;
    audio.src = url;
    audio.play().catch((e) => { if (e.name !== 'AbortError') fail(); });
  }

  function setRoot(freq) {
    rootNote = freq;
    if (!ctx) return;
    for (const d of drones) d.osc.frequency.setTargetAtTime(freq * d.ratio, ctx.currentTime, 1.5);
  }

  // amount: 0 (empty lungs) to 1 (full lungs)
  function breathe(amount) {
    if (waves) waves.gain.setTargetAtTime(0.02 + 0.09 * amount, ctx.currentTime, 0.3);
  }

  function chime(index) {
    if (!ctx || !enabled) return;
    const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = rootNote * 4 * scale[index % scale.length];
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 3.1);
  }

  function setEnabled(on) {
    enabled = on;
    if (track) track.muted = !on;
    if (master) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.2);
  }

  function suspend(hidden) {
    if (track) { if (hidden) track.pause(); else track.play().catch(() => {}); }
    if (!ctx) return;
    if (hidden) ctx.suspend(); else ctx.resume();
  }

  root.Sound = { start, setTrack, setRoot, breathe, chime, setEnabled, suspend };
})(this);
