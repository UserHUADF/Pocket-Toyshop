'use strict';

const $ = id => document.getElementById(id);
const names = { 0: '粉兔', 1: '小鸡', 2: '青蛙', 3: '企鹅', 4: '紫熊',
  row: '横向火箭', col: '纵向火箭', burst: '星星糖', rainbow: '彩虹球' };
const animals = ['rabbit', 'chick', 'frog', 'penguin', 'bear'];
const maxMoves = 20;
const intro = '消到橙框就能守住格子，绿框会长出新格';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let level = 1, score, moves, target, board, cells;
let selected = null, drag = null, busy = false;
let sound = true, audio;

function chime(...notes) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  notes.forEach((frequency, i) => {
    const start = audio.currentTime + i * .065;
    const note = audio.createOscillator(), volume = audio.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.065, start + .012);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .28);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + .3);
  });
}

// Trace the two stepped sides and cut out the interior holes in the same path.
function terrain() {
  const left = [], right = [], holes = [];
  for (let row = 0; row < 8; row++) {
    const line = board.slice(row * 8, row * 8 + 8);
    const a = line.findIndex(v => v !== null), b = line.findLastIndex(v => v !== null) + 1;
    left.push([a, row], [a, row + 1]);
    right.push([b, row], [b, row + 1]);
    for (let x = a; x < b; x++) {
      if (line[x] === null) holes.push([[x, row], [x + 1, row], [x + 1, row + 1], [x, row + 1]]);
    }
  }
  const outline = [...left, ...right.reverse()].filter(([x, y], i, points) =>
    !i || x !== points[i - 1][0] || y !== points[i - 1][1]);
  const path = [outline, ...holes].map(points => {
    return points.map(([x, y], i) => {
      const toward = ([u, v]) => [x * 100 + Math.sign(u - x) * 30, y * 100 + Math.sign(v - y) * 30];
      return (i ? 'L' : 'M') + toward(points.at(i - 1)) + 'Q' + [x * 100, y * 100] + ' ' + toward(points[(i + 1) % points.length]);
    }).join('') + 'Z';
  }).join('');
  return `<svg class="terrain" viewBox="0 0 800 800" aria-hidden="true">
    <defs>
      <path id="shape" d="${path}" fill-rule="evenodd"/>
      <linearGradient id="sea" x2="0" y2="1">
        <stop stop-color="#3687d4"/><stop offset="1" stop-color="#3faee4"/>
      </linearGradient>
      <pattern id="squares" width="200" height="200" patternUnits="userSpaceOnUse">
        <path d="M0 0h100v100H0zM100 100h100v100H100z" fill="#d8fdff" opacity=".19" stroke="none"/>
      </pattern>
    </defs>
    <use href="#shape" stroke="#f8ffff" stroke-width="32"/>
    <use href="#shape" stroke="#a6ebff" stroke-width="20"/>
    <use href="#shape" stroke="#267aca" stroke-width="7" fill="url(#sea)"/>
    <use href="#shape" stroke="none" fill="url(#squares)"/>
  </svg>`;
}

function paint(tiles) {
  tiles.forEach((tile, i) => {
    if (tile === null) return;
    const cell = cells[i];
    cell.classList.toggle('power', typeof tile === 'string');
    cell.firstChild.className = 'piece ' + (animals[tile] || tile);
    cell.setAttribute('aria-label', `第${1 + (i >> 3)}行第${1 + i % 8}列，${names[tile]}`);
  });
}

function update() {
  $('level').textContent = level;
  $('moves').textContent = moves;
  $('moves').parentElement.classList.toggle('low', moves <= 5);
  $('score').textContent = score;
  $('target').textContent = target;
  $('progress').style.width = Math.min(100, score * 100 / target) + '%';
}

function start() {
  const previous = board;
  do {
    board = Game.create();
  } while (previous && board.every((v, i) => (v === null) === (previous[i] === null)));
  selected = drag = null;
  score = 0;
  moves = maxMoves;
  target = Math.min(2400, 1500 + (level - 1) * 150);
  update();
  $('message').textContent = intro;
  $('effects').replaceChildren();
  drawBoard();
  planWind();
  animate($('board'), [{ transform: 'scale(.92)', opacity: .1 }, { transform: 'scale(1)', opacity: 1 }], 240);
}

function drawBoard() {
  $('board').innerHTML = terrain();
  cells = board.map((tile, i) => {
    if (tile === null) return null;
    const cell = document.createElement('button');
    cell.className = 'cell';
    cell.style.left = (i % 8) * 12.5 + '%';
    cell.style.top = (i >> 3) * 12.5 + '%';
    cell.append(document.createElement('span'));
    cell.onpointerdown = e => press(e, i);
    cell.onpointerup = release;
    cell.onpointercancel = () => { drag = null; };
    cell.onclick = e => { if (e.detail === 0 && !busy) tap(i); };
    $('board').append(cell);
    return cell;
  });
  paint(board);
}

function animate(element, frames, duration) {
  return element.animate(frames, { duration: reduced.matches ? 1 : duration, easing: 'ease-out' }).finished;
}

function effect(type, x, y, frames, duration, text = '') {
  if (reduced.matches) return;
  const el = document.createElement('span');
  el.className = type;
  el.style.left = (x + .5) * 12.5 + '%';
  el.style.top = (y + .5) * 12.5 + '%';
  el.textContent = text;
  $('effects').append(el);
  animate(el, frames, duration).then(() => el.remove());
}

function sparkle(wave, points, combo) {
  for (const i of wave.activated) {
    const type = wave.before[i];
    effect('flash ' + type, type === 'row' ? 3.5 : i % 8, type === 'col' ? 3.5 : i >> 3,
      [{ transform: 'scale(.1)' }, { transform: 'scale(1)', opacity: 1 }, { opacity: 0 }], 320);
  }
  const center = wave.activated[0] ?? wave.removed[Math.floor(wave.removed.length / 2)];
  const label = (combo > 1 ? combo + ' 连击  ' : '') + '+' + points;
  effect('points', Math.max(1.5, Math.min(center % 8, 5.5)), center >> 3, [
    { transform: 'translate(-50%, -25%) scale(.5)' },
    { transform: 'translate(-50%, -95%) scale(1)', opacity: 1, offset: .35 },
    { transform: 'translate(-50%, -170%)', opacity: 0 }
  ], 690, label);
  for (const i of wave.removed) {
    for (let n = 0; n < 4; n++) {
      const t = n * Math.PI / 2 + Math.random();
      effect('spark', i % 8, i >> 3, [
        { opacity: 1 }, { transform: `translate(${Math.cos(t)*9}rem,${Math.sin(t)*9}rem) scale(.2)`, opacity: 0 }
      ], 325);
    }
  }
}

async function resolve(wave, combo) {
  const points = wave.removed.length * (10 + Math.min(5, combo - 1) * 2);
  score += points;
  update();
  const rewards = Object.values(wave.created);
  if (rewards.length) $('message').textContent = '获得' + rewards.map(t => names[t]).join('、') + '！点击或交换即可使用';
  const pitch = 480 * Math.pow(1.12, Math.min(combo, 7));
  chime(pitch, pitch * 1.25, pitch * 1.5);
  sparkle(wave, points, combo);
  await Promise.all(wave.removed.map(i => animate(cells[i], [
    { scale: '1' }, { scale: '1.12', opacity: 1, offset: .3 }, { scale: '.2', opacity: 0 }
  ], 195)));

  paint(wave.after);
  const falls = [];
  wave.after.forEach((tile, i) => {
    if (tile === null) return;
    const source = wave.from[i];
    if (source === i && !wave.created[i]) return;
    const fresh = source === null || !!wave.created[source];
    const offset = source === null ? -.72 : (source - i) / 8;
    falls.push(animate(cells[i], [
      { transform: `translateY(${offset * 100}%) scale(${fresh ? .4 : 1})`, opacity: fresh ? 0 : 1 },
      { transform: 'translateY(4%)', opacity: 1, offset: .8 },
      { transform: 'translateY(0)' }
    ], 200 + Math.abs(offset) * 30));
  });
  await Promise.all(falls);
}

let forecast, protectedCells;
function planWind() {
  forecast = moves >= 3 ? Game.forecast(board) : null;
  protectedCells = new Set();
  showWind();
}

function showWind() {
  const markers = $('marks');
  markers.replaceChildren();
  $('count').textContent = forecast ? (3 - (maxMoves - moves) % 3) + ' 步后起风' : '风停了';
  if (!forecast) return;
  for (const i of [...forecast.risk, ...forecast.gain]) {
    const marker = document.createElement('span');
    const isNew = forecast.gain.includes(i), safe = protectedCells.has(i);
    marker.className = isNew ? 'new' : safe ? 'safe' : 'risk';
    marker.style.left = (i % 8) * 12.5 + '%';
    marker.style.top = (i >> 3) * 12.5 + '%';
    marker.innerHTML = '<b>' + (isNew ? '+' : safe ? '✓' : '!') + '</b>';
    markers.append(marker);
  }
}

async function blow() {
  const { gain, risk } = forecast;
  const loss = risk.filter(i => !protectedCells.has(i));
  $('count').textContent = '起风啦';
  $('marks').replaceChildren();
  chime(440, 587, 784);
  await Promise.all(loss.map(i => animate(cells[i], [
    { transform: 'scale(1)' },
    { transform: 'scale(1.08)', offset: .25 },
    { transform: 'translate(55%,-65%) scale(.25) rotate(18deg)', opacity: 0 }
  ], 320)));
  board = Game.wind(board, gain, loss);
  drawBoard();
  $('message').textContent = `新增 ${gain.length} 格 · 守住 ${protectedCells.size} 格 · 吹走 ${loss.length} 格`;
  await Promise.all(gain.map(i => animate(cells[i], [
    { transform: 'translate(-50%,25%) scale(.15)', opacity: 0 },
    { transform: 'scale(1.14)', opacity: 1, offset: .7 },
    { transform: 'scale(1)' }
  ], 360)));
  planWind();
}

function unmark() {
  for (const cell of cells) cell?.classList.remove('chosen', 'hinted');
  selected = null;
}

async function play(a, b) {
  unmark();
  busy = true;
  $('message').textContent = forecast ? intro : '最后两步，冲刺吧！';
  const result = Game.play(board, a, b);
  if (a !== b) {
    await Promise.all([a, b].map((i, k) => {
      const j = k ? a : b;
      const offset = `translate(${(j % 8 - i % 8) * 100}%, ${((j >> 3) - (i >> 3)) * 100}%)`;
      const frames = [{ transform: 'none' }, { transform: offset }];
      if (!result) frames.push(frames[0]);
      return animate(cells[i], frames, result ? 135 : 245);
    }));
  }
  if (!result) {
    $('message').textContent = '这一步没连上，换一对试试吧';
    chime(290, 220);
    busy = false;
    return;
  }
  moves--;
  paint(result.waves[0].before);
  for (const [i, wave] of result.waves.entries()) await resolve(wave, i + 1);
  board = result.board;
  if (forecast) {
    for (const i of forecast.risk) {
      if (typeof board[i] === 'string' || result.waves.some(w => w.removed.includes(i))) protectedCells.add(i);
    }
    if (score < target && (maxMoves - moves) % 3 === 0) await blow();
    else showWind();
  }
  if (score >= target || moves === 0) {
    const win = score >= target;
    $('reward').className = 'piece ' + (win ? 'burst' : 'rabbit');
    $('outcome').textContent = win ? '过关啦！' : '步数用完了';
    $('summary').textContent = `第 ${level} 关 · 得分 ${score} / ${target}`;
    $('again').textContent = win ? '下一关' : '再来一局';
    $('result').showModal();
    chime(...(win ? [523, 659, 784, 1047] : [523, 440, 392]));
  } else if (result.shuffled) {
    $('message').textContent = '没有可消除的组合，已自动重排';
    paint(board);
  }
  busy = false;
}

function adjacent(a, b) {
  return board[b] != null && Math.abs((a >> 3) - (b >> 3)) + Math.abs(a % 8 - b % 8) === 1;
}

function tap(i) {
  if (selected !== null && adjacent(selected, i)) return play(selected, i);
  if (typeof board[i] === 'string') return play(i, i);
  const deselect = selected === i;
  if (selected !== null || !cells[i].classList.contains('hinted')) {
    unmark();
    $('message').textContent = forecast ? intro : '最后两步，冲刺吧！';
  }
  if (!deselect) {
    cells[i].classList.add('chosen');
    selected = i;
    chime(440);
  }
}

function press(e, i) {
  if (!e.isPrimary || e.button !== 0 || busy) return;
  drag = { i, x: e.clientX, y: e.clientY, id: e.pointerId };
  e.currentTarget.setPointerCapture(e.pointerId);
}

function release(e) {
  if (!drag || drag.id !== e.pointerId || busy) return;
  const { i, x, y } = drag;
  drag = null;
  const dx = e.clientX - x, dy = e.clientY - y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < cells[i].offsetWidth * .27) return tap(i);
  const to = i + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * 8);
  if (adjacent(i, to)) play(i, to);
  else unmark();
}

$('hint').onclick = () => {
  if (busy) return;
  unmark();
  const [a, b] = Game.hint(board);
  cells[a].classList.add('hinted');
  cells[b].classList.add('hinted');
  $('message').textContent = a === b ? '点一下发光的道具' : '交换这两个发光的方块';
  chime(660, 880);
};
$('sound').onclick = () => {
  sound = !sound;
  $('sound').classList.toggle('muted', !sound);
  $('sound').title = sound ? '关闭音效' : '开启音效';
  $('sound').setAttribute('aria-label', $('sound').title);
  chime(659, 784);
};
$('help').onclick = () => { if (!busy) $('guide').showModal(); };
for (const btn of document.querySelectorAll('.close, .dismiss')) {
  btn.onclick = () => btn.closest('dialog').close();
}
$('restart').onclick = () => {
  if (busy) return;
  if (moves === maxMoves) start();
  else $('confirm').showModal();
};
$('change').onclick = () => {
  $('confirm').close();
  start();
};
$('result').oncancel = e => e.preventDefault();
$('again').onclick = () => {
  if (score >= target) level++;
  $('result').close();
  start();
};
start();
