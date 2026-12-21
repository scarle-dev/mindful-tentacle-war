/*
 * Anonymous usage counts, sent to PostHog: how long each screen was in view,
 * and how the worry list was changed. No worry or message text is ever sent,
 * and nothing is stored in the browser. Location is worked out by PostHog from
 * the IP address.
 *
 * Nothing is sent from this computer, or while TOKEN is 'YOUR_PROJECT_TOKEN'.
 *
 * The file is not called analytics.js because ad blockers often block that name.
 */
(function (root) {
  const TOKEN = 'phc_CcFd4eMdw7KQ7b8HF4DsKz73iobKJekxxKwiNr4WLjdF'; // public project token
  const HOST = 'https://eu.i.posthog.com'; // https://us.i.posthog.com for a US project

  // Turns the rows of the worry list into numbers only.
  // rows: [{ word, message, strength, origin }], origin being the place in builtIn
  // of the worry a row started as, if it started as one.
  function summarise(rows, builtIn) {
    const counts = { kept: 0, tweaked: 0, renamed: 0, added: 0, removed: 0, own_messages: 0, strengths: [] };
    const seen = new Set();
    let started = 0;
    for (const row of rows) {
      const word = row.word.trim();
      if (!word || seen.has(word)) continue;
      seen.add(word);
      const message = row.message.trim();
      const original = builtIn[row.origin];
      counts.strengths.push(row.strength);
      if (message && (!original || message !== original.message)) counts.own_messages++;
      if (!original) {
        counts.added++;
        continue;
      }
      started++;
      if (word !== original.word) counts.renamed++;
      else if (message !== original.message || row.strength !== original.strength) counts.tweaked++;
      else counts.kept++;
    }
    counts.removed = builtIn.length - started;
    return counts;
  }

  // Times each screen while the tab is in view. now() is in milliseconds.
  function create({ send, now, visible }) {
    let current = null; // { screen, level }
    let since = null;   // when timing began; null while the tab is out of view
    let inView = visible;
    let lastWorries = '';

    function flush() {
      if (current && since !== null) {
        const seconds = Math.round((now() - since) / 1000);
        if (seconds >= 1) send('screen_time', { ...current, seconds });
      }
      since = null;
    }

    return {
      screen(screen, level) {
        flush();
        current = level ? { screen, level } : { screen };
        if (inView) since = now();
      },
      hide() {
        flush();
        inView = false;
      },
      show() {
        inView = true;
        if (current && since === null) since = now();
      },
      // Sent only when the list differs from the last one sent.
      worries(properties) {
        const text = JSON.stringify(properties);
        if (text === lastWorries) return;
        lastWorries = text;
        send('worries', properties);
      },
    };
  }

  const LOCAL = ['', 'localhost', '127.0.0.1', '[::1]'];
  const enabledOn = (hostname, token = TOKEN) => token !== 'YOUR_PROJECT_TOKEN' && !LOCAL.includes(hostname);

  // The tracker for this visit. When not enabled, it sends nothing.
  function start() {
    const enabled = enabledOn(window.location.hostname) && Boolean(window.crypto && window.crypto.randomUUID);
    const visit = enabled ? window.crypto.randomUUID() : ''; // new on each load, never stored
    const send = (event, properties) => {
      if (!enabled) return;
      fetch(`${HOST}/i/v0/e/`, {
        method: 'POST',
        keepalive: true, // lets it finish if the tab is closing
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: TOKEN,
          event,
          distinct_id: visit,
          properties: { ...properties, $process_person_profile: false },
        }),
      }).catch(() => { /* blocked or offline: the game carries on */ });
    };
    return { ...create({ send, now: () => performance.now(), visible: !document.hidden }), enabled };
  }

  const Stats = { summarise, create, enabledOn, start };

  if (typeof module !== 'undefined' && module.exports) module.exports = Stats;
  else root.Stats = Stats;
})(this);
