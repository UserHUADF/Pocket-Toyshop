import { describe, expect, it } from 'vitest';
import { createBoardState } from '../src/core/board';
import { initLevel, performSwap } from '../src/core/engine';
import { findBestHint } from '../src/core/matcher';
import { LevelConfig } from '../src/core/types';

// 0 瓶 0
// 1  0 2
const level: LevelConfig = {
  id: 1, name: '护送星光瓶', rows: 2, cols: 3, moves: 5,
  colors: [0, 1, 2, 3], layout: ['...', '...'],
  goals: [{ type: 'drop', dropType: 'milk', target: 1 }],
  drops: [{ r: 0, c: 1, dropType: 'milk' }],
  presetPieces: [
    { r: 0, c: 0, kind: 'animal', color: 0 },
    { r: 0, c: 2, kind: 'animal', color: 0 },
    { r: 1, c: 0, kind: 'animal', color: 1 },
    { r: 1, c: 1, kind: 'animal', color: 0 },
    { r: 1, c: 2, kind: 'animal', color: 2 },
  ],
};

describe('收集物交换提示', () => {
  it('唯一可行操作是向下交换星光瓶时，保留原盘并提示这一步', () => {
    const state = initLevel(level, { seed: 12 });
    const hint = findBestHint(state)!;
    expect(hint).toMatchObject({ a: { r: 0, c: 1 }, b: { r: 1, c: 1 }, reason: 'match' });
    expect(state).toEqual(createBoardState(level, { seed: 12 }));
    expect(performSwap(state, hint.a, hint.b).status).toBe('won');
  });

  it('收集物交换能合成五消时，优先于四消', () => {
    const state = initLevel({
      ...level, cols: 5, layout: ['.....', '.....'],
      drops: [{ r: 0, c: 2, dropType: 'milk' }],
      presetPieces: [
        ...[0, 1, 3, 4].map(c => ({ r: 0, c, kind: 'animal' as const, color: 0 as const })),
        ...([1, 2, 0, 3, 1] as const).map((color, c) => ({ r: 1, c, kind: 'animal' as const, color })),
      ],
    }, { seed: 12 });
    const hint = findBestHint(state)!;
    expect(hint).toMatchObject({ a: { r: 0, c: 2 }, b: { r: 1, c: 2 }, reason: 'power_create' });
    expect(performSwap(state, hint.a, hint.b).events).toContainEqual(expect.objectContaining({
      type: 'match_merge', created: expect.objectContaining({ power: expect.stringMatching(/^(bomb|rainbow)$/) }),
    }));
  });
});

it('彩虹球相邻有多个颜色，优先提示还没收齐的目标色', () => {
  const state = initLevel({
    ...level, rows: 3, layout: ['...', '...', '...'], drops: [],
    presetPieces: [
      { r: 1, c: 1, kind: 'power', power: 'rainbow' },
      { r: 0, c: 1, kind: 'animal', color: 0 },
      { r: 1, c: 0, kind: 'animal', color: 1 },
      { r: 1, c: 2, kind: 'animal', color: 3 },
      { r: 2, c: 1, kind: 'animal', color: 2 },
    ],
    goals: [{ type: 'animal', color: 0, target: 1 }, { type: 'animal', color: 2, target: 1 }],
  }, { seed: 12 });
  state.goals[0].current = 1;
  const hint = findBestHint(state)!;
  expect(hint).toMatchObject({ a: { r: 1, c: 1 }, b: { r: 2, c: 1 } });
  expect(performSwap(state, hint.a, hint.b).status).toBe('won');
});
