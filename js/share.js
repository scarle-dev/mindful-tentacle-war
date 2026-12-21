/*
 * Share links. The words, messages and sound address live after the # in the link,
 * which browsers do not send to the web server. Anyone holding the link can
 * still read them, and everything read from a link is treated as untrusted.
 */
(function (root) {
  const MAX_WORDS = 12;   // the most any level shows
  const MAX_LENGTH = 32;
  const MAX_MESSAGE = 60;
  const MAX_URL = 500;
  const MIDDLE_STRENGTH = 5;

  // control characters and the invisible ones that reorder text
  const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

  const tidy = (text, length) =>
    Array.from(String(text).replace(HIDDEN, '').trim()).slice(0, length).join('').trim();

  // A whole number from 1 to 10; anything else counts as the middle.
  function cleanStrength(value) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) && n >= 1 && n <= 10 ? n : MIDDLE_STRENGTH;
  }

  // Each entry is a worry with a strength and, optionally, the message shown when it is
  // released. Accepts { word, message, strength } objects, or lines of "word | message",
  // which is how they are written in a link.
  function cleanEntries(input) {
    const list = Array.isArray(input) ? input : String(input || '').split('\n');
    const found = new Map();
    for (const raw of list) {
      let first;
      let message;
      let strength;
      if (typeof raw === 'object') {
        // | separates the two in a link, so it cannot be part of a worry
        first = String(raw.word).replace(/\|/g, '/');
        message = raw.message;
        strength = raw.strength;
      } else {
        const [head, ...rest] = String(raw).split('|');
        first = head;
        message = rest.join('|');
      }
      const word = tidy(first, MAX_LENGTH);
      if (word && !found.has(word)) {
        found.set(word, { word, message: tidy(message || '', MAX_MESSAGE), strength: cleanStrength(strength) });
      }
    }
    return [...found.values()].slice(0, MAX_WORDS);
  }

  // The same entry written back as one line.
  const toLine = ({ word, message }) => (message ? `${word} | ${message}` : word);

  // Only secure web addresses; anything else becomes ''.
  function cleanAudio(input) {
    const text = String(input || '').trim();
    if (!text || text.length > MAX_URL) return '';
    try {
      const url = new URL(text);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  function makeLink(page, words, audio) {
    const params = new URLSearchParams();
    for (const entry of cleanEntries(words)) {
      params.append('w', toLine(entry));
      params.append('s', entry.strength); // in the same order as the words
    }
    const sound = cleanAudio(audio);
    if (sound) params.set('a', sound);
    return `${String(page).split('#')[0]}#${params}`;
  }

  // Returns null when the link carries nothing usable.
  function read(hash) {
    const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const strengths = params.getAll('s');
    const entries = cleanEntries(params.getAll('w').map((line, i) => {
      const [word, ...rest] = line.split('|');
      return { word, message: rest.join('|'), strength: strengths[i] };
    }));
    const audio = cleanAudio(params.get('a'));
    return entries.length || audio ? { entries, audio } : null;
  }

  const Share = { MAX_WORDS, MAX_MESSAGE, cleanEntries, toLine, cleanAudio, makeLink, read };

  if (typeof module !== 'undefined' && module.exports) module.exports = Share;
  else root.Share = Share;
})(this);
