import { describe, expect, it } from 'vitest';
import { initLevel, useLineTool } from '../src/core/engine';
import { findBestHint, findMatches } from '../src/core/matcher';
import type { LevelConfig } from '../src/core/types';

const level: LevelConfig = {
  id: 99, name: '行列工具', rows: 5, cols: 6, moves: 10,
  layout: ['......', '......', '...#..', '......', '......'],
  colors: [0, 1, 2, 3, 4],
  goals: [{ type: 'animal', color: 0, target: 100 }],
};

describe('整行和整列工具', () => {
  it('横扫越过缺口，触发落点的纵向火箭且不推进回合', () => {
    const pos = { r: 2, c: 1 };
    const state = initLevel({
      ...level,
      presetPieces: [{ ...pos, kind: 'power', power: 'rocket_v' }],
      honey: [{ r: 0, c: 5 }],
    }, { seed: 3 });
    state.movesUsed = 3;
    state.movesLeft = 7;

    const turn = useLineTool(state, pos, 'h');
    expect(turn.valid).toBe(true);
    expect(turn.events.filter(e => e.type === 'rocket_fire')).toMatchObject([
      { origin: pos, axes: ['h'], bandWidth: 1, affected: [0, 1, 2, 4, 5].map(c => ({ r: 2, c })) },
      { origin: pos, axes: ['v'], bandWidth: 1, affected: [0, 1, 2, 3, 4].map(r => ({ r, c: 1 })) },
    ]);
    expect(turn.events.some(e => e.type === 'honey_spread')).toBe(false);
    expect(state).toMatchObject({ movesLeft: 7, movesUsed: 3, status: 'playing' });
    expect(turn.events.some(e => e.type === 'fall')).toBe(true);
    expect(turn.scoreGained).toBeGreaterThan(0);
    expect(turn.scoreGained).toBe(state.score);
    expect(findMatches(state)).toHaveLength(0);
    expect(findBestHint(state)).not.toBeNull();
  });

  it('整列按层击破障碍、铺设草皮并结算目标', () => {
    const state = initLevel({
      ...level,
      crates: [{ r: 3, c: 2, hp: 1 }],
      ice: [{ r: 1, c: 2, hp: 1 }],
      carpet: [{ r: 0, c: 2 }],
      goals: [{ type: 'crate', target: 1 }, { type: 'ice', target: 1 }],
    }, { seed: 5 });
    const turn = useLineTool(state, { r: 3, c: 2 }, 'v');
    expect(turn.events[0]).toMatchObject({ type: 'rocket_fire', axes: ['v'] });
    expect(turn.events.filter(e => e.type === 'goal_collect')).toHaveLength(2);
    expect(state.grid.every(row => row[2].underlay?.type === 'carpet')).toBe(true);
    expect(state.movesLeft).toBe(10);
    expect(turn.status).toBe('won');
  });

  it('整行仅有免伤收集物时不消耗工具', () => {
    const state = initLevel({
      ...level,
      drops: Array.from({ length: level.cols }, (_, c) => ({ r: 1, c, dropType: 'milk' })),
    }, { seed: 6 });
    const before = structuredClone(state);
    expect(useLineTool(state, { r: 1, c: 1 }, 'h')).toMatchObject({ valid: false, events: [] });
    expect(state).toEqual(before);
  });

  it('拒绝缺口、越界和已结束的棋局，不改动棋盘', () => {
    const state = initLevel(level, { seed: 1 });
    const before = structuredClone(state);
    expect(useLineTool(state, { r: 2, c: 3 }, 'v').valid).toBe(false);
    expect(useLineTool(state, { r: -1, c: 2 }, 'h').valid).toBe(false);
    state.status = 'lost';
    expect(useLineTool(state, { r: 1, c: 1 }, 'v').valid).toBe(false);
    expect(state).toEqual({ ...before, status: 'lost' });
  });
});
