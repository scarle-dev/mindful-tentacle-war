/*
 * How much the player held on, level by level. It is measured in the game: the
 * share of a level spent holding. It is not invented or smoothed, so if the
 * number goes up, it says so.
 *
 * records: { [levelIndex]: { held (0..1), holds, letGos } }
 */
(function (root) {
  const played = (records) => Object.keys(records).map(Number).sort((a, b) => a - b);
  const percent = (share) => Math.round(share * 100);

  function summarise(records, current) {
    const held = percent(records[current].held);
    const first = played(records)[0];
    if (first === current) {
      return [held ? `You held on for ${held}% of this level.` : 'You did not hold on at all this level.'];
    }
    const was = percent(records[first].held);
    const verdict = held < was ? 'You are holding on less.'
      : held > was ? 'You held on more this time, and that is okay.'
        : 'About the same as before.';
    return [`Holding on: ${was}% on level ${first + 1}, ${held}% now. ${verdict}`];
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // One small bar chart. columns: [{ tick, value, label, tip, now }]
  function chart(title, max, columns) {
    const figure = element('figure', 'chart');
    figure.appendChild(element('figcaption', '', title));
    const plot = element('div', 'plot');
    for (const c of columns) {
      const column = element('div', 'column');
      column.tabIndex = 0;
      column.dataset.tip = c.tip;
      column.setAttribute('role', 'img');
      column.setAttribute('aria-label', c.tip);
      const track = element('div', 'track');
      const bar = element('div', 'bar');
      bar.style.height = `${(c.value / max) * 100}%`;
      if (c.now) bar.appendChild(element('span', 'value', c.label));
      track.appendChild(bar);
      column.appendChild(track);
      column.appendChild(element('div', c.now ? 'tick now' : 'tick', c.tick));
      plot.appendChild(column);
    }
    figure.appendChild(plot);
    return figure;
  }

  function table(records) {
    const details = element('details');
    details.appendChild(element('summary', '', 'Show as a table'));
    const grid = element('table');
    const row = (cells, tag) => {
      const tr = element('tr');
      for (const text of cells) tr.appendChild(element(tag, '', text));
      grid.appendChild(tr);
    };
    row(['Level', 'Held on'], 'th');
    for (const i of played(records)) row([String(i + 1), `${percent(records[i].held)}%`], 'td');
    details.appendChild(grid);
    return details;
  }

  function render(container, records, current, names) {
    container.textContent = '';
    container.appendChild(chart('Holding on, % of each level', 100, played(records).map((i) => {
      const r = records[i];
      return {
        tick: String(i + 1),
        value: percent(r.held),
        label: `${percent(r.held)}%`,
        now: i === current,
        tip: `Level ${i + 1} ${names[i]}: held on ${percent(r.held)}% · holds ${r.holds} · let go ${r.letGos}`,
      };
    })));
    for (const line of summarise(records, current)) {
      container.appendChild(element('p', 'summary', line));
    }
    container.appendChild(table(records));
  }

  const Progress = { summarise, render };

  if (typeof module !== 'undefined' && module.exports) module.exports = Progress;
  else root.Progress = Progress;
})(this);
