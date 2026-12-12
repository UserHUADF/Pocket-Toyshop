const Game = (() => {
  const colors = [0, 1, 2, 3, 4];
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const power = tile => typeof tile === 'string';
  const distance = (a, b) => Math.abs(a % 8 - b % 8) + Math.abs((a >> 3) - (b >> 3));

  function create() {
    const board = Array(64).fill(0);
    const corners = pick([[2, 1, 1, 1], [2, 2, 1, 1], [2, 2, 2, 1], [3, 1, 1, 1], [3, 2, 1, 1]]);
    for (const corner of [0, 7, 56, 63]) {
      const size = pick(corners);
      corners.splice(corners.indexOf(size), 1);
      for (let i = 0; i < 64; i++) {
        if (distance(i, corner) < size) board[i] = null;
      }
    }
    const hole = pick([19, 20, 26, 27, 28, 29, 34, 35, 36, 37, 43, 44]);
    const holes = Math.min(pick([0, 1, 1, 2]), board.filter(t => t !== null).length - 52);
    if (holes > 0) board[hole] = null;
    if (holes === 2) board[63 - hole] = null;
    const center = [...board.keys()].filter(i =>
      i % 8 >= 2 && i % 8 <= 5 && i >= 16 && i < 48 && board[i] !== null
    );
    const a = pick(center);
    const b = pick(center.filter(i => distance(i, a) >= 3));
    const items = [pick(['row', 'col']), 'burst', 'rainbow'];
    board[a] = pick(items);
    board[b] = pick(items.filter(t => t !== board[a]));
    deal(board, true);
    return board;
  }

  // Fill in reading order, excluding any color that completes a line or square.
  function deal(board, wantLine) {
    do {
      for (let i = 0; i < 64; i++) {
        if (typeof board[i] !== 'number') continue;
        const x = i % 8;
        board[i] = pick(colors.filter(c =>
          !(x >= 2 && board[i - 1] === c && board[i - 2] === c) &&
          !(board[i - 8] === c && board[i - 16] === c) &&
          !(x && board[i - 1] === c && board[i - 8] === c && board[i - 9] === c)
        ));
      }
    } while (!hint(board, wantLine));
  }

  function matches(board) {
    const groups = [];
    // Overlapping lines and squares form a single reward, even at T and L junctions.
    function add(indices, item) {
      const cells = new Set(indices);
      for (let k = groups.length - 1; k >= 0; k--) {
        const other = groups[k];
        if (!indices.some(i => other.cells.has(i))) continue;
        for (const i of other.cells) cells.add(i);
        item = item === 'rainbow' || other.item === 'rainbow' ? 'rainbow' : 'burst';
        groups.splice(k, 1);
      }
      groups.push({ cells, item });
    }
    for (let i = 0; i < 64; i++) {
      const c = board[i], x = i % 8;
      if (typeof c !== 'number') continue;
      if (x < 7 && board[i + 1] === c && board[i + 8] === c && board[i + 9] === c) {
        add([i, i + 1, i + 8, i + 9], 'burst');
      }
      for (const step of [1, 8]) {
        if ((step === 8 || x > 0) && board[i - step] === c) continue;
        const end = step === 8 ? 64 : i + 8 - x;
        if (i + 2 * step >= end || board[i + step] !== c || board[i + 2 * step] !== c) continue;
        const line = [];
        for (let j = i; j < end && board[j] === c; j += step) line.push(j);
        const arrow = step === 1 ? 'row' : 'col';
        add(line, line.length >= 5 ? 'rainbow' : line.length === 4 ? arrow : null);
      }
    }
    return groups;
  }

  function hint(input, wantLine = false) {
    const board = input.slice();
    let basic, burst;
    for (let a = 0; a < 64; a++) {
      if (typeof board[a] !== 'number') continue;
      for (const b of [a + 1, a + 8]) {
        if (typeof board[b] !== 'number' || board[a] === board[b] || distance(a, b) !== 1) continue;
        [board[a], board[b]] = [board[b], board[a]];
        const groups = matches(board);
        [board[a], board[b]] = [board[b], board[a]];
        if (groups.some(g => g.item && g.item !== 'burst')) return [a, b];
        if (groups.some(g => g.item)) burst ??= [a, b];
        if (groups.length) basic ??= [a, b];
      }
    }
    if (wantLine) return null;
    if (burst) return burst;
    const i = board.findIndex(power);
    return i < 0 ? basic || null : [i, i];
  }

  function activate(board, removed, moved) {
    const activated = [];
    // Set iteration also visits newly hit items, with no double activation.
    for (const i of removed) {
      if (!power(board[i])) continue;
      activated.push(i);
      let color;
      if (board[i] === 'rainbow') {
        if (moved.includes(i)) color = moved.map(j => board[j]).find(t => typeof t === 'number');
        if (color === undefined) {
          const counts = colors.map(c => board.filter(t => t === c).length);
          color = counts.indexOf(Math.max(...counts));
        }
      }
      for (let j = 0; j < 64; j++) {
        if (board[j] === null) continue;
        const dx = Math.abs(i % 8 - j % 8), dy = Math.abs((i >> 3) - (j >> 3));
        if ((board[i] === 'row' && dy === 0) || (board[i] === 'col' && dx === 0) ||
            (board[i] === 'burst' && dx <= 1 && dy <= 1) || board[j] === color) {
          removed.add(j);
        }
      }
    }
    return activated;
  }

  function fall(before, removed, created) {
    const after = Array(64).fill(null), from = Array(64).fill(null);
    for (let bottom = 56; bottom < 64; bottom++) {
      let to = bottom;
      for (let i = bottom; i >= 0; i -= 8) {
        if (before[i] === null) {
          to = i - 8; // Each vertical segment refills above its own bottom.
        } else if (!removed.has(i) || created[i]) {
          after[to] = created[i] || before[i];
          from[to] = i;
          to -= 8;
        }
      }
    }
    for (let i = 0; i < 64; i++) {
      if (before[i] !== null && after[i] === null) after[i] = pick(colors);
    }
    return { after, from };
  }

  function play(input, a, b = a) {
    if (input[a] == null || input[b] == null || distance(a, b) > 1) return null;
    if (a === b && !power(input[a])) return null;
    let board = input.slice(), moved = [b, a];
    [board[a], board[b]] = [board[b], board[a]];
    const waves = [];
    while (true) {
      const removed = new Set(moved.filter(i => power(board[i])));
      const created = {};
      for (const { cells, item } of matches(board)) {
        for (const i of cells) removed.add(i);
        if (!item) continue;
        const at = moved.find(i => cells.has(i)) ?? [...cells][Math.floor(cells.size / 2)];
        created[at] = item;
      }
      if (!removed.size) break;
      const activated = activate(board, removed, moved);
      const { after, from } = fall(board, removed, created);
      waves.push({ before: board, removed: [...removed], created, activated, after, from });
      board = after;
      moved = [];
    }
    if (!waves.length) return null;
    const shuffled = !board.some(power) && !hint(board);
    if (shuffled) {
      board = board.slice();
      deal(board, false);
    }
    return { board, waves, shuffled };
  }

  // Add at concave corners or gaps. Test every subset of losses because a player
  // can save any combination of the marked cells during the three moves.
  function forecast(board) {
    const indices = [...board.keys()];
    const occupied = (map, i) => map[i] != null;
    const neighbors = (map, i) => [i - 8, i + 8, i - 1, i + 1].filter(j =>
      occupied(map, j) && distance(i, j) === 1);
    const coast = indices.filter(i => typeof board[i] === 'number' &&
      (i % 8 === 0 || i % 8 === 7 || board[i - 1] === null || board[i + 1] === null) &&
      (i % 8 <= 2 || i % 8 >= 5));
    const map = board.slice(), gain = [], risk = [];
    while (gain.length < 2 && map.filter(v => v !== null).length < 62) {
      const choices = indices.filter(i => {
        if (map[i] !== null || !neighbors(map, i).some(j => Math.abs(i-j) === 1)) return false;
        const expanded = map.slice();
        expanded[i] = 0;
        return solid(expanded);
      });
      if (!choices.length) break;
      const i = pick(choices);
      map[i] = 0;
      gain.push(i);
    }

    function solid(cells) {
      for (let r = 0; r < 8; r++) {
        const row = cells.slice(r * 8, r * 8 + 8);
        if (row.filter(v => v !== null).length < 3) return false;
        const span = row.slice(row.findIndex(v => v !== null), row.findLastIndex(v => v !== null) + 1);
        if (span.some((v, x) => v === null && span[x+1] === null)) return false;
      }
      return indices.every(i => {
        if (cells[i] === null) return true;
        const adj = neighbors(cells, i);
        return adj.length >= 2 && adj.some(j => {
          const d = j - i;
          return occupied(cells, i-d) && distance(i, i-d) === 1 ||
            occupied(cells, j+d) && distance(j, j+d) === 1;
        });
      });
    }
    const variants = [map];
    while (coast.length && risk.length < 3) {
      const i = coast.splice(Math.floor(Math.random()*coast.length), 1)[0];
      const options = variants.map(b => { const copy = b.slice(); copy[i] = null; return copy; });
      if (options.every(solid)) {
        risk.push(i);
        variants.push(...options);
      }
    }
    return { gain, risk };
  }

  function wind(input, gain, loss) {
    const board = input.slice();
    for (const i of loss) if (!power(board[i])) board[i] = null;
    for (const i of gain) {
      board[i] = pick(colors.filter(c => {
        board[i] = c;
        return !matches(board).length;
      }));
    }
    if (!hint(board)) deal(board, false);
    return board;
  }

  return { create, hint, play, forecast, wind };
})();

if (typeof module !== 'undefined') module.exports = Game;
