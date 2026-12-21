/*
 * Large release messages. Worries often go at the same moment, so each message
 * waits its turn, fades in slowly, rests and dissolves.
 */
(function (root) {
  const IN = 1.1;
  const REST = 1.6;
  const OUT = 1.2;
  const SHOW = IN + REST + OUT;

  function create() {
    let current = null; // { item, age }
    let waiting = [];

    return {
      add(item) {
        waiting.push(item);
      },

      // Move time on. Returns null when there is nothing to show, otherwise
      // the item, its opacity (0..1) and whether it is on its way out.
      tick(dt) {
        if (current) {
          current.age += dt;
          if (current.age >= SHOW) current = null;
        }
        if (!current && waiting.length) current = { item: waiting.shift(), age: 0 };
        if (!current) return null;
        const { item, age } = current;
        const opacity = Math.max(0, Math.min(1, age / IN, (SHOW - age) / OUT));
        return { item, opacity, leaving: age > IN + REST };
      },

      busy() {
        return current !== null || waiting.length > 0;
      },

      clear() {
        current = null;
        waiting = [];
      },
    };
  }

  const Flashes = { IN, SHOW, create };

  if (typeof module !== 'undefined' && module.exports) module.exports = Flashes;
  else root.Flashes = Flashes;
})(this);
