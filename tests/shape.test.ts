import { verifiedSeeds } from '../src/levels/playable';
import { describe, expect, it, vi } from 'vitest';
import { hasWallBetween } from '../src/core/board';
import { initLevel, performSwap, performTapPower } from '../src/core/engine';
import { resolveGravity } from '../src/core/gravity';
import { findBestHint, findMatches } from '../src/core/matcher';
import type { LevelConfig } from '../src/core/types';
import { getLevelById, LEVELS } from '../src/levels/levels';
import { shapeLevel } from '../src/levels/shape';
import { loadProfile } from '../src/meta/store';

describe('内置关卡随机轮廓', () => {
  it('第一关控制在 41 格以内，有多种轮廓和纵向凹口', () => {
    const boards = Array.from({ length: 24 }, (_, seed) => shapeLevel(LEVELS[0], seed).layout);
    expect(boards.every(layout => layout.join('').replaceAll('#', '').length <= 41)).toBe(true);
    expect(boards.some(layout => layout.some(row => /\.#+\./.test(row)))).toBe(true);
    expect(new Set(boards.map(layout => layout.join('/'))).size).toBeGreaterThanOrEqual(16);
  });

  it('第 11 关右侧栅栏外只有两列，最右列不能被截成只能凑田字的两格', () => {
    for (let seed = 0; seed < 16; seed++) {
      const level = shapeLevel(LEVELS[10], seed);
      const outer = level.layout.slice(2, 6).map(row => row.at(-1)).join('');
      expect(outer).not.toBe('#..#');
    }
  });

  it('栅栏能挡住直接换位，狭窄处也有绕行通路', () => {
    const levels = [...LEVELS, getLevelById(21), getLevelById(24), getLevelById(27)];
    expect(LEVELS[4].walls).toHaveLength(2);
    for (const level of levels.filter(l => l.walls?.length)) {
      for (let seed = 0; seed < 24; seed++) {
        const state = initLevel(shapeLevel(level, seed), { seed });
        const tiles = state.grid.flat().filter(cell => cell.active);
        const reached = new Set([tiles[0]]);
        for (const cell of reached) {
          for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const next = state.grid[cell.r + dr]?.[cell.c + dc];
            if (next?.active && !hasWallBetween(state, cell, next)) reached.add(next);
          }
        }
        expect(reached.size, '第 ' + level.id + ' 关').toBe(tiles.length);
        const { r, c } = level.walls![0];
        expect(hasWallBetween(state, { r, c }, { r, c: c + 1 })).toBe(true);
        expect(performSwap(state, { r, c }, { r, c: c + 1 }).valid).toBe(false);
        expect(state.movesUsed).toBe(0);
      }
    }
  });

  it.each(LEVELS)('第 $id 关可复现，保留任务和教学，所有格子均有补给路径', level => {
    const original = [...level.layout];
    const layouts = new Set<string>();
    for (let seed = 0; seed < 32; seed++) {
      const shaped = shapeLevel(level, seed);
      const key = shaped.layout.join('/');
      if (layouts.has(key)) continue;
      layouts.add(key);
      expect(shapeLevel(level, seed)).toEqual(shaped);
      expect(shaped).toEqual({ ...level, layout: shaped.layout });
      const state = initLevel(shaped, { seed });
      expect(findMatches(state)).toHaveLength(0);
      expect(findBestHint(state)).not.toBeNull();

      for (const items of [level.crates, level.clouds, level.ice, level.honey, level.carpet,
        level.drops, level.presetPieces, level.walls, level.tutorial?.arrow]) {
        for (const { r, c } of items ?? []) expect(state.grid[r][c].active).toBe(true);
      }
      for (const { r, c, side } of level.walls ?? []) {
        if (side === 'right') expect(state.grid[r][c + 1].active).toBe(true);
      }
      for (const { c } of level.drops ?? []) {
        expect(shaped.layout.map(row => row[c])).toEqual(original.map(row => row[c]));
      }
      if (level.drops?.length) {
        // 收集物可以被交换到边列，底部每列都应有出口。
        expect(state.grid.at(-1)!.every(cell => cell.exit)).toBe(true);
      }
      for (const cell of state.grid.flat()) {
        const ch = original[cell.r][cell.c];
        if (ch === 'S' || ch === 'E' || ch === '#') {
          expect(shaped.layout[cell.r][cell.c]).toBe(ch);
        }
        // 清空障碍和普通棋子，验证收集物能直达出口且整盘可重新填满。
        if (cell.piece?.kind !== 'drop') cell.piece = null;
        cell.blocker = cell.overlay = null;
      }
      const { dropEvents } = resolveGravity(state);
      expect(dropEvents.filter(e => e.type === 'drop_collect')).toHaveLength(level.drops?.length ?? 0);
      expect(state.grid.flat().every(cell => !cell.active || cell.piece)).toBe(true);

      if (level.tutorial?.arrow) {
        const turn = performSwap(initLevel(shaped, { seed }), ...level.tutorial.arrow);
        expect(turn.valid).toBe(true);
        if (level.id === 1) {
          expect(turn.events.find(e => e.type === 'match_merge')?.created.power).toBe('rocket_h');
        }
      }
    }
    expect(layouts.size).toBeGreaterThanOrEqual(4);
    expect(level.layout).toEqual(original);
  });

  function checkStableTerrain(level: LevelConfig, seed = 37) {
    const state = initLevel(level, { seed });
    const terrain = () => state.grid.map(row => row.map(({ active, spawner, exit }) => [active, spawner, exit]));
    const initial = terrain();
    for (let i = 0; i < level.moves && state.status === 'playing'; i++) {
      const hint = findBestHint(state);
      expect(hint).not.toBeNull();
      const { a, b } = hint!;
      const turn = a.r === b.r && a.c === b.c ? performTapPower(state, a) : performSwap(state, a, b);
      expect(turn.valid).toBe(true);
      expect(Number.isInteger(state.score)).toBe(true);
      expect(findMatches(state)).toHaveLength(0);
      expect(terrain()).toEqual(initial);
    }
    expect(state.status).not.toBe('playing');
    return state.status;
  }

  it.each([5, 12, 15, 17, 19, 20])('第 %i 关每步结算后轮廓和出入口固定，直至结束均有合法操作', id => {
    checkStableTerrain(shapeLevel(LEVELS[id - 1], 37));
  });

  it.each([[8, 7], [10, 29], [19, 36], [20, 41]])('第 %i 关原彩虹球通关路线在限制转化后仍能正常结算', (id, seed) => {
    checkStableTerrain(shapeLevel(LEVELS[id - 1], seed), seed);
  });

  it.each([[12, 2], [13, 8], [16, 3]])('第 %i 关旧提示样例在目标优先时仍可正常结算', (id, seed) => {
    checkStableTerrain(shapeLevel(LEVELS[id - 1], seed), seed);
  });

  it.each(LEVELS)('第 $id 关不靠开局加成、赠步和手动工具也能按提示通关', level => {
    const seed = verifiedSeeds[level.id - 1];
    expect(checkStableTerrain(shapeLevel(level, seed), seed)).toBe('won');
  });

  it('旧版工坊地图保留自定义缺口，忽略已停用的动态地形设置', () => {
    const saved = {
      ...LEVELS[4], id: 901, difficulty: 'wind', wind: { enabled: true, interval: 3 },
      layout: ['#......#', '........', '........', '........', '........', '........', '..#.....', '........'],
    };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ customLevels: [saved] }) });
    try {
      const [level] = loadProfile().customLevels;
      expect(level.layout).toEqual(saved.layout);
      checkStableTerrain(level);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
