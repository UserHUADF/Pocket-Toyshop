import { afterEach, expect, it, vi } from 'vitest';
import { sfx } from '../src/audio/sfx';
import { initLevel, performSwap, performTapPower } from '../src/core/engine';
import { BoardCanvas } from '../src/render/boardCanvas';

vi.mock('../src/render/sprites', () => ({ tileColor: () => '#fff' }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sfx.setEnabled(true);
});

function setup() {
  sfx.setEnabled(false);
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('ResizeObserver', class { observe() {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  const canvas = Object.assign(new EventTarget(), {
    style: {},
    getContext: () => ({ save() {}, scale() {}, clearRect() {}, restore() {} }),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture() {},
  });
  const swap = vi.fn();
  const tap = vi.fn();
  const view = new BoardCanvas(canvas as unknown as HTMLCanvasElement, { onSwapAttempt: swap, onTapCell: tap });
  const state = initLevel({
    id: 1, name: '手势', rows: 6, cols: 6, moves: 10, colors: [0, 1, 2, 3, 4],
    layout: ['......', '......', '....#.', '......', '......', '......'],
    walls: [{ r: 2, c: 2, side: 'left' }],
    goals: [{ type: 'animal', color: 1, target: 20 }],
  }, { seed: 9 });
  view.syncFromState(state);
  function pointer(type: string, r: number, c: number) {
    const { x, y } = view.cellCenter(r, c);
    canvas.dispatchEvent(Object.assign(new Event(type), {
      pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y,
    }));
  }
  const swipe = (r: number, c: number, dr: number, dc: number) => {
    pointer('pointerdown', r, c);
    pointer('pointermove', r + dr, c + dc);
    pointer('pointerup', r + dr, c + dc);
  };
  return { view, state, pointer, swipe, swap, tap };
}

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

it('飞机飞行中可划过航线上的稳定格，不能移动起落点或引擎已换掉的棋子', () => {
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

it.each([
  ['copter', 'planes', 7], ['rocket_h', 'beams', 5], ['bomb', 'waves', 3],
] as const)('彩虹球合成的 %s 在同一帧全部出发，命中后才补棋', async (power, layer, count) => {
  const { view, state } = setup();
  const a = { r: 3, c: 2 }, b = { r: 3, c: 3 };
  state.grid[3][2].piece = { id: state.nextPieceId++, kind: 'power', power: 'rainbow' };
  state.grid[3][3].piece = { id: state.nextPieceId++, kind: 'power', power };
  view.syncFromState(state);
  const { events } = performSwap(state, a, b);
  const playback = view.playTimeline(events, state);
  for (let i = 0; i < 120 && !view[layer].length; i++) {
    view['update'](.02);
    await Promise.resolve();
  }
  expect(view[layer]).toHaveLength(count);
  expect(view[layer].every(fx => fx.t === 0)).toBe(true);
  for (let i = 0; i < 500 && view['playing'].size; i++) {
    view['update'](.04);
    await Promise.resolve();
  }
  expect(await playback).toBe(true);
  expect(view['syncedScore']).toBe(state.score);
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
    expect(finish).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledBefore(light);
    expect(light).toHaveBeenCalledBefore(release);
    expect(release).toHaveBeenCalledBefore(finish);
    expect(match).not.toHaveBeenCalled();
  },
);
