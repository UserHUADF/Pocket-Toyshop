import { afterEach, expect, it, vi } from 'vitest';
import { sfx } from '../src/audio/sfx';
import { initLevel, performSwap, performTapPower, performTurn, useShuffleTool } from '../src/core/engine';
import { startPuzzle } from '../src/levels/clockwork';
import { getLevelById } from '../src/levels/levels';
import { stageHint } from '../src/levels/playable';
import { shapeLevel } from '../src/levels/shape';
import { BoardCanvas } from '../src/render/boardCanvas';
import { drawRainbow } from '../src/render/rainbowEffects';

vi.mock('../src/render/sprites', () => ({ tileColor: () => '#fff', discoAtlas: {} }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sfx.setEnabled(true);
});

function setup() {
  sfx.setEnabled(false);
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    getContext: () => ({ save() {}, scale() {}, clearRect() {}, restore() {} }),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
  });
  const swap = vi.fn();
  const tap = vi.fn();
  const turn = vi.fn();
  const view = new BoardCanvas(canvas as unknown as HTMLCanvasElement, { onSwapAttempt: swap, onTapCell: tap, onTurn: turn });
  const state = initLevel({
    id: 1, name: '手势', rows: 6, cols: 6, moves: 10, colors: [0, 1, 2, 3, 4],
    layout: ['......', '......', '....#.', '......', '......', '......'],
    walls: [{ r: 2, c: 2, side: 'left' }],
    goals: [{ type: 'animal', color: 1, target: 20 }],
  }, { seed: 9 });
  view.syncFromState(state);
  function pointer(type: string, r: number, c: number, time = type === 'pointerdown' ? 0 : 200) {
    const { x, y } = view.cellCenter(r, c);
    const event = Object.assign(new Event(type), {
      pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y,
    });
    Object.defineProperty(event, 'timeStamp', { value: time });
    canvas.dispatchEvent(event);
  }
  const swipe = (r: number, c: number, dr: number, dc: number) => {
    pointer('pointerdown', r, c);
    pointer('pointermove', r + dr, c + dc);
    pointer('pointerup', r + dr, c + dc);
  };
  return { view, state, pointer, swipe, swap, tap, turn };
}

// 另一路动画还在播放时不会全盘同步。要在最后一次同步之前检查可交互的镜像格。
it.each([
  [6, 1, '冰罩吸收伤害后原木片仍可见'],
  [8, 4, '收走星光瓶的出口保留同批补入的棋子'],
  [16, 16, '双球清盘后空放的连锁彩球不残留'],
  [3, 3, '重排后可以立即按新位置操作'],
] as const)('第 %i 关种子 %i，%s', async (id, seed, _reason) => {
  const { view } = setup();
  const state = initLevel(shapeLevel(getLevelById(id), seed), {
    seed, preBoosters: ['rocket', 'bomb', 'rainbow', 'copter'], superRainbow: id === 16,
  });
  view.syncFromState(state);
  const sync = view.syncFromState.bind(view);
  vi.spyOn(view, 'syncFromState').mockImplementation(current => {
    expect(view['visGrid']).toEqual(current.grid);
    const ids = current.grid.flatMap(row => row.flatMap(cell => cell.piece ? [cell.piece.id] : []));
    expect(new Set(view['visPieces'].keys())).toEqual(new Set(ids));
    sync(current);
  });
  const { a, b } = stageHint(state)!;
  const { valid, events } = id === 3 ? useShuffleTool(state) : performSwap(state, a, b);
  expect(valid).toBe(true);
  if (id === 6) {
    const merge = events.find(e => e.type === 'match_merge')!;
    expect(merge.cells.some(p => view['visGrid'][p.r][p.c].overlay)).toBe(true);
  }
  if (id === 8) expect(events.some(e => e.type === 'drop_collect')).toBe(true);
  if (id === 16) expect(events.some(e => e.type === 'rainbow_zap' && !e.targets.length)).toBe(true);
  const play = view.playTimeline(events, state);
  for (let i = 0; i < 800 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect(await play).toBe(true);
});

it('钥匙只响应中心点击，拖离、系统取消和工具模式均不扣步，四角仍可划动', () => {
  const { state, pointer, swipe, swap, turn, view } = setup();
  state.level.dials = [{ r: 3, c: 2 }];
  swipe(3.5, 2.5, 0, 0);
  expect(turn).toHaveBeenCalledWith({ r: 3, c: 2 });
  swipe(3.5, 2.5, 0, .6);
  pointer('pointerdown', 3.5, 2.5);
  pointer('pointercancel', 3.5, 2.5);
  pointer('pointerup', 3.5, 2.5);
  swipe(3, 2, 0, 1);
  expect(swap).toHaveBeenCalledWith({ r: 3, c: 2 }, { r: 3, c: 3 });
  view.setToolMode('hammer');
  swipe(3.5, 2.5, 0, 0);
  expect(turn).toHaveBeenCalledTimes(1);
});

it('画布换关后不再把手势交给上一关', () => {
  const { view, swipe, tap, swap } = setup();
  view.destroy();
  swipe(1, 1, 0, 1);
  swipe(1, 1, 0, 0);
  expect(swap).not.toHaveBeenCalled();
  expect(tap).not.toHaveBeenCalled();
});

it('长划越过地图或停在镂空处，只交换起点和该方向的相邻格', () => {
  const { swipe, swap } = setup();
  swipe(2, 2, -9, 0);
  swipe(2, 2, 0, 2);
  swipe(3, 2, 0, -10);
  swipe(3, 2, 10, 0);
  expect(swap.mock.calls).toEqual([
    [{ r: 2, c: 2 }, { r: 1, c: 2 }],
    [{ r: 2, c: 2 }, { r: 2, c: 3 }],
    [{ r: 3, c: 2 }, { r: 3, c: 1 }],
    [{ r: 3, c: 2 }, { r: 4, c: 2 }],
  ]);
});

it('不穿墙、不越过缺口，拖回起点和系统中断都不提交', () => {
  const { swipe, pointer, swap, tap } = setup();
  swipe(2, 2, 0, -10);
  swipe(2, 3, 0, 10);
  swipe(0, 1, -9, 0);
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pointer('pointerdown', 2, 2);
    pointer('pointermove', 2, 10);
    pointer(end, 2, 2);
  }
  expect(swap).not.toHaveBeenCalled();
  expect(tap).not.toHaveBeenCalled();
});

it('轻碰保留点选，短划不必等手指越过格子边缘', () => {
  const { swipe, tap, swap } = setup();
  swipe(1, 1, .04, .03);
  swipe(1, 1, .36, .02);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }]]);
  expect(swap.mock.calls).toEqual([[{ r: 1, c: 1 }, { r: 2, c: 1 }]]);
});

it('快划即使只收到按下和松开也能交换，短距离慢移和轻触抖动仍是点选', () => {
  const { pointer, swap, tap } = setup();
  for (const [dr, dc] of [[0, .20], [-.19, .01], [.04, -.20], [.18, 0]]) {
    pointer('pointerdown', 3, 2, 0);
    pointer('pointerup', 3 + dr, 2 + dc, 48);
  }
  expect(swap.mock.calls.map(([, to]) => to)).toEqual([
    { r: 3, c: 3 }, { r: 2, c: 2 }, { r: 3, c: 1 }, { r: 4, c: 2 },
  ]);
  for (const [dr, dc, ms] of [[.04, .04, 30], [.18, .17, 50], [0, .20, 320]]) {
    pointer('pointerdown', 3, 2, 0);
    pointer('pointerup', 3 + dr, 2 + dc, ms);
  }
  expect(tap).toHaveBeenCalledTimes(3);
  expect(swap).toHaveBeenCalledTimes(4);
});

it('划过阈值或格边后轻微回抖仍生效，拉回起点则取消', () => {
  const { pointer, swap, tap } = setup();
  for (const [peak, end] of [[.30, .23], [.52, .46], [.38, .03], [1.2, .32]]) {
    pointer('pointerdown', 1, 1, 0);
    pointer('pointermove', 1, 1 + peak, 25);
    pointer('pointerup', 1, 1 + end, 55);
  }
  expect(swap.mock.calls).toEqual(Array(2).fill([{ r: 1, c: 1 }, { r: 1, c: 2 }]));
  expect(tap).not.toHaveBeenCalled();
});

it('贴边轻触即使抖到相邻格或缺口，仍点选按下的格子', () => {
  const { swipe, tap, swap } = setup();
  swipe(1, 1.48, 0, .05);
  swipe(2, 3.48, .01, .04);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }], [{ r: 2, c: 3 }]]);
  expect(swap).not.toHaveBeenCalled();
});

it('短划没有吞操作的区间，靠边起手也按位移主轴交换', () => {
  const { swipe, pointer, tap, swap } = setup();
  swipe(1, 1, .21, 0);
  swipe(1, 1, .27, 0);
  swipe(1, 1.48, .31, .05);
  pointer('pointerdown', 1, 1);
  pointer('pointerup', 1, 1.30);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }]]);
  expect(swap.mock.calls).toEqual([
    [{ r: 1, c: 1 }, { r: 2, c: 1 }],
    [{ r: 1, c: 1 }, { r: 2, c: 1 }],
    [{ r: 1, c: 1 }, { r: 1, c: 2 }],
  ]);
});

it('46px 单格上，6px、150ms 的定向快划生效，位移更小或更慢时仍算轻点', () => {
  const { pointer, view, swap, tap } = setup();
  view['cellSize'] = 46;
  for (const [px, ms] of [[6, 150], [5, 150], [6, 151]]) {
    pointer('pointerdown', 1, 1);
    pointer('pointerup', 1, 1 + px / 46, ms);
  }
  expect(swap.mock.calls).toEqual([[{ r: 1, c: 1 }, { r: 1, c: 2 }]]);
  expect(tap).toHaveBeenCalledTimes(2);
});

it('跟手预览短划，拉回后不触发点击或换位', () => {
  const { view, state, pointer, tap, swap } = setup();
  const held = view['visPieces'].get(state.grid[1][1].piece!.id)!;
  pointer('pointerdown', 1, 1);
  pointer('pointermove', 1, 1.38);
  view['update'](.05);
  expect(held.c).toBeCloseTo(1.38, 1);
  pointer('pointerup', 1, 1.04);
  view['update'](.08);
  expect(held.c).toBeCloseTo(1, 2);
  expect(tap).not.toHaveBeenCalled();
  expect(swap).not.toHaveBeenCalled();
});

it.each([0, .8])('已经滑过 %s 格时，木扣声只在接近落位时响一次', async offset => {
  const { view, state } = setup();
  const a = { r: 1, c: 1 }, b = { r: 1, c: 2 };
  const pieceA = state.grid[1][1].piece!, pieceB = state.grid[1][2].piece!;
  view['visPieces'].get(pieceA.id)!.c += offset;
  const sound = vi.spyOn(sfx, 'swap');
  const playback = view.playTimeline([{ type: 'swap', a, b, pieceA, pieceB, valid: true }], state);
  const duration = view['tweens'][0].duration;
  view['update'](duration - .055);
  expect(sound).not.toHaveBeenCalled();
  view['update'](.025);
  expect(sound).toHaveBeenCalledTimes(1);
  view['update'](.04);
  await playback;
  expect(sound).toHaveBeenCalledTimes(1);
});

it('工具模式没有划动换位，快速轻点偏移 7px 仍作用在起点', () => {
  const { view, pointer, tap, swap } = setup();
  view['cellSize'] = 46;
  view.setToolMode('hammer');
  pointer('pointerdown', 1, 1);
  pointer('pointerup', 1, 1 + 7 / 46, 110);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }]]);
  expect(swap).not.toHaveBeenCalled();
});

it('单格工具可以点障碍，滑动取消使用', () => {
  const { view, state, swipe, tap, swap } = setup();
  state.grid[1][1].blocker = { type: 'crate', hp: 1, maxHp: 1 };
  state.grid[1][1].piece = null;
  view.syncFromState(state);
  view.setToolMode('hammer');
  swipe(1, 1.48, 0, .04);
  swipe(1, 1, 0, 1);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }]]);
  expect(swap).not.toHaveBeenCalled();
});

it('同列短途飞行沿侧弧进入目标，不冲过目标再原路折返', () => {
  const { view, state } = setup();
  const from = { r: 3, c: 5 }, to = { r: 2, c: 5 };
  void view.playTimeline([{ type: 'copter_launch', origin: from, flights: [{ id: 1, from, to }] }], state);
  const flight = view['boomerangs'][0];
  expect(flight.ctrlY).toBeGreaterThan(flight.toY);
  expect(flight.ctrlY).toBeLessThan(flight.fromY);
  expect(flight.ctrlX).toBeLessThan(flight.fromX);
});

it('回旋镖飞向左侧也持续自转，携带的道具保持正向', () => {
  const { view, state } = setup();
  const from = { r: 2, c: 5 }, to = { r: 4, c: 0 };
  void view.playTimeline([{ type: 'copter_launch', origin: from,
    flights: [{ id: 1, from, to, payloadPower: 'bomb' }] }], state);
  const sprite = vi.fn();
  const frames = new Set<number>();
  const flight = view['boomerangs'][0];
  for (let i = 0; i < 40; i++) {
    flight.t = flight.duration * i / 40;
    sprite.mockClear();
    view['drawFlight']({ sprite } as never, flight);
    const body = sprite.mock.calls.filter(([key]) => key === 'flight').at(-1)!;
    expect(body[3]).toBeGreaterThan(0);
    expect(body[7]).toBeGreaterThanOrEqual(0);
    expect(body[7]).toBeLessThan(108);
    frames.add(body[7]);
    expect(sprite.mock.calls.find(([key]) => key === 'power:bomb')?.[5]).toBe(0);
  }
  expect(frames.size).toBeGreaterThan(25);
});

it('火箭每扫过一格才触发该格的命中动画', async () => {
  const { view, state } = setup();
  const origin = { r: 3, c: 0 };
  state.grid[3][0].piece = { id: state.nextPieceId++, kind: 'power', power: 'rocket_h' };
  view.syncFromState(state);
  const { events } = performTapPower(state, origin);
  const playback = view.playTimeline(events, state);
  const beam = view['beams'][0];
  const step = view.cellCenter(3, 1).x - beam.x;
  for (let i = 0; i < 50; i++) {
    view['update'](.008);
    await Promise.resolve();
    const t = beam.t / (beam.duration * .82);
    const distance = beam.reach * t * (.48 + .52 * t) / step;
    for (let c = 1; c < 6; c++) {
      if (Math.abs(c - distance) > .2) expect(!!view['visGrid'][3][c].piece).toBe(c > distance);
    }
  }
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect(await playback).toBe(true);
});

it('回旋镖飞行中可划过航线上的稳定格，不能移动起落点或引擎已换掉的棋子', () => {
  const { view, state, pointer, swipe, swap, tap } = setup();
  const from = { r: 0, c: 0 }, to = { r: 5, c: 5 };
  view.setBusy(true);
  void view.playTimeline([{ type: 'copter_launch', origin: from, flights: [{ id: 1, from, to }] }], state);
  swipe(0, 0, 0, 0);
  swipe(1, 1, 0, .05);
  pointer('pointerdown', 3, 3);
  state.grid[3][3].piece!.id++;
  pointer('pointerup', 3, 3);
  expect(tap.mock.calls).toEqual([[{ r: 1, c: 1 }]]);
  swipe(0, 0, 0, 1);
  swipe(5, 4, 0, 1);
  swipe(3, 3, 0, 1);
  swipe(2, 2, 1, 0);
  state.status = 'won';
  swipe(1, 1, 1, 0);
  expect(swap.mock.calls).toEqual([[{ r: 2, c: 2 }, { r: 3, c: 2 }]]);
});

it('换位落稳且不再参与后续动画的棋子可以马上接下一划', async () => {
  const { view, swipe, swap } = setup();
  const state = initLevel({
    id: 1, name: '连划', rows: 8, cols: 8, moves: 20, colors: [0, 1, 2, 3, 4],
    layout: Array(8).fill('........'), goals: [{ type: 'animal', color: 1, target: 60 }],
  }, { seed: 1 });
  view.syncFromState(state);
  const a = { r: 2, c: 3 }, b = { r: 2, c: 4 }, c = { r: 1, c: 4 };
  const first = performSwap(state, a, b);
  expect(first.valid).toBe(true);
  view.setBusy(true);
  const playing = view.playTimeline(first.events, state);
  swipe(2, 4, -1, 0);
  expect(swap).not.toHaveBeenCalled();
  view['update'](.19);
  await Promise.resolve();
  expect(view.canSlide(a)).toBe(false);
  swipe(2, 4, -1, 0);
  expect(swap.mock.calls).toEqual([[b, c]]);
  const next = performSwap(state, b, c);
  expect(next.valid).toBe(true);
  const concurrent = view.playTimeline(next.events, state);
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect([await playing, await concurrent].filter(Boolean)).toHaveLength(1);
  expect(state.movesLeft).toBe(18);
  expect(view['syncedScore']).toBe(state.score);
  expect(view['visGrid']).toEqual(state.grid);
});

it('两个独立机关能同时上弦，重复点正在转动的机关不会多扣一步', async () => {
  const { view, swipe, turn } = setup();
  const state = startPuzzle(2);
  view.syncFromState(state);
  const tracks: Promise<boolean>[] = [];
  turn.mockImplementation(key => {
    const step = performTurn(state, key);
    expect(step.valid).toBe(true);
    view.setBusy(true);
    tracks.push(view.playTimeline(step.events, state));
  });
  swipe(1.5, 1.5, 0, 0);
  swipe(1.5, 1.5, 0, 0);
  expect(turn).toHaveBeenCalledTimes(1);
  swipe(1.5, 4.5, 0, 0);
  expect(turn).toHaveBeenCalledTimes(2);
  expect(view['theatre'].turns.size).toBe(2);
  expect(state.movesUsed).toBe(2);
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect((await Promise.all(tracks)).filter(Boolean)).toHaveLength(1);
  expect(state.status).toBe('won');
  expect(view['visGrid']).toEqual(state.grid);
});

it.each([
  ['copter', 'boomerangs'], ['rocket_h', 'beams'], ['bomb', 'waves'],
] as const)('彩虹球合成的 %s 在同一帧全部出发，命中后才补棋', async (power, layer) => {
  const { view, state } = setup();
  const a = { r: 3, c: 2 }, b = { r: 3, c: 3 };
  state.grid[3][2].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
  state.grid[3][3].piece = { id: state.nextPieceId++, kind: 'power', power };
  view.syncFromState(state);
  const count = Math.max(...state.level.colors.map(color =>
    state.grid.flat().filter(cell => cell.piece?.kind === 'animal' && cell.piece.color === color).length));
  const { events } = performSwap(state, a, b);
  const playback = view.playTimeline(events, state);
  let castDuration = 0;
  for (let i = 0; i < 160 && !view[layer].length; i++) {
    view['update'](.02);
    await Promise.resolve();
    for (const fx of view['rainbows']) castDuration = fx.duration;
  }
  expect(castDuration).toBe(1960);
  expect(view[layer]).toHaveLength(count);
  expect(view[layer].every(fx => fx.t === 0)).toBe(true);
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect(await playback).toBe(true);
  expect(view['syncedScore']).toBe(state.score);
  expect(view['visGrid']).toEqual(state.grid);
});

it('普通和超级迪斯科球待机时保持静止，激活后从第一帧放大并加速', () => {
  const { view, state } = setup();
  state.grid[3][2].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
  state.grid[3][3].piece = { id: state.nextPieceId++, kind: 'power', power: 'super_rainbow' };
  view.syncFromState(state);
  const sprite = vi.fn();
  const idle = () => {
    sprite.mockClear();
    view.frame({ sprite, layout: vi.fn(), paintFloor: vi.fn(), paintLights: vi.fn() } as never, .4);
    return sprite.mock.calls.filter(([key]) => key === 'power:rainbow' || key === 'power:super_rainbow');
  };
  const start = idle();
  expect(start).toHaveLength(2);
  expect(idle()).toEqual(start);

  const drawImage = vi.fn();
  const gradient = () => ({ addColorStop() {} });
  const ctx = { drawImage, save() {}, restore() {}, beginPath() {}, moveTo() {}, quadraticCurveTo() {},
    arc() {}, stroke() {}, rotate() {}, fill() {}, fillRect() {}, createLinearGradient: gradient, createRadialGradient: gradient };
  const frames = [0, 100, 200, 300, 400, 500].map(elapsed => {
    drawRainbow(ctx as never, { kind: 'cast', origin: { r: 0, c: 0 }, elapsed, duration: 1185, superMode: false, color: '#fff', rays: [] }, 46);
    const [, x, y, , , , , size] = drawImage.mock.lastCall!;
    return { frame: (x + 8 * y) / 160, size };
  });
  expect(frames[0].frame).toBe(0);
  expect(frames[2].size).toBeGreaterThan(frames[0].size);
  expect(frames[5].frame - frames[4].frame).toBeGreaterThan(frames[2].frame - frames[1].frame);
});

it('迪斯科球按激光到达顺序爆开，扫射途中仍能看见未命中的目标', async () => {
  const { view, state } = setup();
  const origin = { r: 3, c: 2 };
  state.grid[3][2].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
  view.syncFromState(state);
  const { events } = performTapPower(state, origin);
  const playing = view.playTimeline(events, state);
  const fx = [...view['rainbows']][0];
  if (fx.kind !== 'cast') throw Error('未触发激光');
  expect(fx.rays[0].arrival).toBe(560);
  expect(fx.rays[1].arrival - fx.rays[0].arrival).toBe(55);
  expect(fx.duration - fx.rays.at(-1)!.arrival).toBe(320);
  const ids = fx.rays.map(({ pos: { r, c } }) => view['visGrid'][r][c].piece!.id);
  for (let i = 0; i < 80; i++) {
    view['update'](.01);
    await Promise.resolve();
  }
  expect(view['rainbows'].has(fx)).toBe(true);
  expect(view['visPieces'].has(ids[0])).toBe(false);
  expect(view['visPieces'].has(ids[ids.length - 1])).toBe(true);
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect(await playing).toBe(true);
  expect(view['rainbows'].size).toBe(0);
  expect(view['syncedScore']).toBe(state.score);
});

it('双球围绕中点合并，波前由近到远命中，余光结束后才补棋', async () => {
  const { view, state } = setup();
  const a = { r: 3, c: 2 }, b = { r: 3, c: 3 };
  for (const p of [a, b]) state.grid[p.r][p.c].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
  view.syncFromState(state);
  const near = state.grid[2][2].piece!.id, far = state.grid[0][5].piece!.id;
  const { events } = performSwap(state, a, b);
  const playback = view.playTimeline(events, state);
  const advance = async (ms: number) => {
    for (let i = 0; i < ms; i += 10) {
      view['update'](.01);
      await Promise.resolve();
    }
  };
  await advance(920);
  const fx = [...view['rainbows']][0];
  expect(fx).toMatchObject({ kind: 'wave', origin: { r: 3, c: 2.5 }, duration: 1460 });
  await advance(740);
  expect(view['visPieces'].has(near)).toBe(false);
  expect(view['visPieces'].has(far)).toBe(true);
  await advance(610);
  expect(view['visPieces'].has(far)).toBe(false);
  expect(view['rainbows'].has(fx)).toBe(true);
  expect(view['visGrid'][0][5].piece).toBeNull();
  await advance(6000);
  expect(await playback).toBe(true);
  expect(view['rainbows'].size).toBe(0);
  expect(view['visGrid']).toEqual(state.grid);
});

it.each(['single', 'rainbow', 'copter', 'rocket_h', 'bomb'] as const)(
  '彩虹球和 %s 从选中到消失只奏一次主句，中途有点亮和收束音', async partner => {
    const { view, state } = setup();
    const a = { r: 3, c: 2 }, b = { r: 3, c: 3 };
    state.grid[a.r][a.c].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
    if (partner !== 'single') {
      state.grid[b.r][b.c].piece = { id: state.nextPieceId++, kind: 'power', power: partner };
    }
    view.syncFromState(state);
    const { events } = partner === 'single' ? performTapPower(state, a) : performSwap(state, a, b);
    const finish = vi.fn();
    const start = vi.spyOn(sfx, 'rainbowStart').mockReturnValue(finish);
    const light = vi.spyOn(sfx, 'rainbowChime');
    const release = vi.spyOn(sfx, 'rainbowRelease');
    const match = vi.spyOn(sfx, 'match');
    const fall = events.findIndex(e => e.type === 'fall');
    const playback = view.playTimeline(events.slice(0, fall), state);
    for (let i = 0; i < 400 && view['playing'].size; i++) {
      view['update'](.02);
      await Promise.resolve();
    }
    await playback;
    expect(start).toHaveBeenCalledOnce();
    expect(light).toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
    if (partner !== 'single') {
      expect(release).toHaveBeenCalledWith(partner === 'rainbow' ? 'double' : partner === 'rocket_h' ? 'rocket' : partner);
    }
    expect(finish).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledBefore(light);
    expect(light).toHaveBeenCalledBefore(release);
    expect(release).toHaveBeenCalledBefore(finish);
    expect(match).not.toHaveBeenCalled();
  },
);
