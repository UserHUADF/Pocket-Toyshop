import { describe, expect, it } from 'vitest';
import {
  addExtraMoves, initLevel, performSwap, performTapPower, performTurn,
  useGloveTool, useHammerTool, useLineTool, useShuffleTool,
} from '../src/core/engine';
import { dialCells } from '../src/core/board';
import { findMatches } from '../src/core/matcher';
import { puzzleCount, puzzleHint, startPuzzle } from '../src/levels/clockwork';
import { getLevelById } from '../src/levels/levels';
import { shapeLevel } from '../src/levels/shape';
import type { BoardState, ColorId } from '../src/core/types';

const key = { r: 1, c: 2 };
const corners = [key, { r: 1, c: 3 }, { r: 2, c: 3 }, { r: 2, c: 2 }];

function clock() {
  const state = initLevel({
    id: 6, name: '上弦', rows: 5, cols: 6, colors: [0, 1, 2, 3, 4],
    moves: 3, layout: Array(5).fill('......'), dials: [key],
    goals: [{ type: 'animal', color: 0, target: 60 }],
  }, { seed: 81 });
  for (const row of state.grid) for (const cell of row) {
    cell.piece = { kind: 'animal', color: (cell.r * 2 + cell.c) % 5 as ColorId, id: cell.piece!.id };
  }
  return state;
}

describe('发条转盘', () => {
  it('把星光瓶转入出口后，补位产生的四消在同一步结算', () => {
    const dial = { r: 2, c: 1 };
    const state = initLevel({
      id: 6, name: '出口', rows: 4, cols: 4, moves: 3, layout: Array(4).fill('....'),
      dials: [dial], colors: [0, 1, 2, 3], drops: [{ r: 2, c: 2, dropType: 'milk' }],
      goals: [{ type: 'drop', target: 1, dropType: 'milk' }, { type: 'animal', color: 0, target: 4 }],
    }, { seed: 8 });
    const { events } = performTurn(state, dial);
    expect(events.map(e => e.type).slice(0, 4)).toEqual(['turn', 'drop_collect', 'goal_collect', 'fall']);
    expect(['copter', 'rocket_h']).toContain(events.find(e => e.type === 'match_merge')?.created.power);
    expect(findMatches(state)).toEqual([]);
    expect(state.movesUsed).toBe(1);
    expect(state.status).toBe('won');
  });

  it('顺时针转动四格，保留道具，不成组也落位，只用一步', () => {
    const state = clock();
    state.grid[1][2].piece = { kind: 'power', power: 'rainbow', id: state.nextPieceId++ };
    state.grid[1][3].piece = { kind: 'power', power: 'bomb', id: state.nextPieceId++ };
    const pieces = () => corners.map(p => state.grid[p.r][p.c].piece);
    const [a, b, c, d] = pieces();
    const step = performTurn(state, key);
    expect(step.valid).toBe(true);
    expect(pieces()).toEqual([d, a, b, c]);
    expect(step.events.map(e => e.type)).toEqual(['turn']);
    expect(state.movesUsed).toBe(1);
    expect(state.movesLeft).toBe(2);
  });

  it('转到目标色后正常合成，最后一步优先结算胜利', () => {
    const state = clock();
    for (const [r, c] of [[1, 0], [1, 1], [2, 2], [2, 1]]) {
      state.grid[r][c].piece = { kind: 'animal', color: 0, id: state.grid[r][c].piece!.id };
    }
    expect(findMatches(state)).toHaveLength(0);
    state.goals[0].target = 4;
    state.movesLeft = 1;
    const step = performTurn(state, key);
    expect(step.events[0].type).toBe('turn');
    expect(step.events).toContainEqual(expect.objectContaining({ type: 'match_merge' }));
    expect(step.status).toBe('won');
    expect(state.movesLeft).toBe(0);
  });

  it('未设置机关、越界、缺口、冰封、障碍、栅栏和结算后均不能转动', () => {
    const cases: ((state: BoardState) => void)[] = [
      s => { s.level.dials = []; },
      s => { s.grid[1][2].active = false; },
      s => { s.grid[2][3].overlay = { type: 'ice', hp: 1, maxHp: 1 }; },
      s => { s.grid[1][2].blocker = { type: 'honey', hp: 1, maxHp: 1 }; },
      s => { s.grid[2][3].walls.left = true; },
      s => { s.status = 'lost'; },
    ];
    for (const mutate of cases) {
      const state = clock();
      mutate(state);
      const snapshot = structuredClone(state);
      expect(performTurn(state, key).valid).toBe(false);
      expect(performTurn(state, { r: -1, c: 4 }).valid).toBe(false);
      expect(state).toEqual(snapshot);
    }
  });

  it('正式机关只出现在合适的位置，读档后仍然可用', () => {
    for (const id of [1, 6, 8, 11, 16, 26, 36, 106, 506]) {
      const level = getLevelById(id);
      for (const seed of [1, 7, 19, 50]) {
        const state = initLevel(shapeLevel(level, seed), { seed });
        if (id === 1) expect(state.level.dials).toBeUndefined();
        if (id === 6) expect(state.level.dials).toHaveLength(1);
        for (const pos of state.level.dials ?? []) {
          expect(dialCells(state, pos)).toHaveLength(4);
          const resumed = JSON.parse(JSON.stringify(state));
          expect(performTurn(resumed, pos)).toEqual(performTurn(state, pos));
          expect(resumed).toEqual(state);
        }
      }
    }
  });
});

describe('发条谜局', () => {
  const pairs = ['rocket_rocket', 'rocket_bomb', 'rainbow_copter', 'bomb_bomb', 'rainbow_rainbow'];
  it.each(Array.from({ length: puzzleCount }, (_, i) => i + 1))('第 %i 幕从静盘开始，提示在限步内解题', number => {
    const state = startPuzzle(number);
    expect(findMatches(state)).toHaveLength(0);
    const combos: string[] = [];
    for (let i = 0; i < state.level.moves; i++) {
      const snapshot = structuredClone(state);
      const hint = puzzleHint(state)!;
      expect(hint).toBeTruthy();
      expect(state).toEqual(snapshot);
      const result = hint.b ? performSwap(state, hint.a, hint.b) : performTurn(state, hint.a);
      expect(result.valid).toBe(true);
      expect(result.shuffled).toBe(false);
      expect(state.moveGiftsOffered).toBe(0);
      for (const e of result.events) if (e.type === 'combo_merge') combos.push(e.comboKind);
    }
    expect(combos).toEqual(number <= 3 ? [] : [pairs[number - 4]]);
    expect(state.status).toBe('won');
    expect(state.movesLeft).toBe(0);
    expect(puzzleHint(state)).toBeNull();
  });

  it('不允许借用正式关的工具、点爆、普通换位或续步', () => {
    const state = startPuzzle(4);
    const snapshot = structuredClone(state);
    const a = { r: 2, c: 2 }, b = { r: 2, c: 3 };
    expect(performTapPower(state, a).valid).toBe(false);
    expect(performSwap(state, a, b).valid).toBe(false);
    expect(performSwap(state, a, { r: 2, c: 4 }).valid).toBe(false);
    expect(useHammerTool(state, a).valid).toBe(false);
    expect(useLineTool(state, a, 'v').valid).toBe(false);
    expect(useShuffleTool(state).valid).toBe(false);
    expect(useGloveTool(state, a, b).valid).toBe(false);
    expect(state).toEqual(snapshot);
    performTurn(state, a);
    performTurn(state, a);
    addExtraMoves(state);
    expect(state.status).toBe('lost');
    expect(state.movesLeft).toBe(0);
  });

  it('走错一步后不再指向不可达的解法，重开保留原题', () => {
    const state = startPuzzle(8);
    const snapshot = structuredClone(state);
    performTurn(state, state.level.dials![2]);
    expect(puzzleHint(state)).toBeNull();
    expect(startPuzzle(8)).toEqual(snapshot);
  });
});
