import { performSwap, performTapPower } from '../src/core/engine';
import { prepareStage, stageHint } from '../src/levels/playable';
import { nextRandom } from '../src/core/board';
import { describe, expect, it, vi } from 'vitest';
import { getLevelById } from '../src/levels/levels';
import { shapeLevel } from '../src/levels/shape';
import { loadProfile, recordLevelWin, saveProfile } from '../src/meta/store';

describe('连续关卡', () => {
  it('横向扩展为四种尺寸，保留两条独立的橡果通道', () => {
    const sizes = new Set<string>();
    for (let id = 21; id <= 120; id++) {
      const board = shapeLevel(getLevelById(id), id);
      sizes.add(board.rows + '×' + board.cols);
      expect(board.layout.join('').replaceAll('#', '').length).toBeLessThanOrEqual(64);
      if (board.drops) {
        expect(new Set(board.drops.map(p => p.c)).size).toBe(2);
        for (const { c } of board.drops) expect(board.layout.every(row => row[c] === '.')).toBe(true);
      }
    }
    expect(sizes).toEqual(new Set(['7×9', '7×10', '8×9', '8×10']));
  });

  it('前三关保留教学余量，护送关还要选色，章末挑战限步', () => {
    expect([1, 2, 3].map(i => getLevelById(i).moves)).toEqual([11, 11, 11]);
    for (const id of [8, 11]) {
      expect(getLevelById(id).goals.map(g => g.type)).toEqual(['drop', 'animal']);
    }
    expect(getLevelById(20).moves).toBe(14);
  });

  it('后续关按关号复现目标，同主题的后期挑战增加双层障碍', () => {
    const layers = (id: number) => getLevelById(id).crates!.filter(p => p.hp === 2).length;
    expect(layers(121)).toBeGreaterThan(layers(21));
    expect(getLevelById(121).moves).toBeLessThanOrEqual(getLevelById(21).moves);
    const configs = Array.from({ length: 100 }, (_, i) => getLevelById(21 + i));
    configs.forEach((cfg, idx) => {
      expect(cfg.id).toBe(idx + 21);
      expect(cfg).toEqual(getLevelById(cfg.id));
    });
    expect(new Set(configs.map(l => JSON.stringify(l.goals))).size).toBeGreaterThan(30);
    expect(getLevelById(100001).id).toBe(100001);
  });

  it('旧版完成 20 关自动接上新关，重玩不跳关且可解锁与工坊同编号的正式关', () => {
    const db = new Map();
    vi.stubGlobal('localStorage', { getItem: db.get.bind(db), setItem: db.set.bind(db) });
    try {
      const p = loadProfile();
      p.unlockedLevel = 20;
      saveProfile(p);
      expect(loadProfile().unlockedLevel).toBe(20);
      p.levelStars[20] = 1;
      saveProfile(p);
      const profile = loadProfile();
      expect(profile.unlockedLevel).toBe(21);
      for (const i of [21, 20, 22]) recordLevelWin(profile, getLevelById(i), 2800, 4);
      expect(loadProfile().unlockedLevel).toBe(23);
      profile.unlockedLevel = 900;
      recordLevelWin(profile, getLevelById(900), 3000, 0);
      expect(loadProfile().unlockedLevel).toBe(901);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it('随机候选连续失败时，后备盘仍按备战页的步数和目标开始', async () => {
  vi.stubGlobal('crypto', { getRandomValues: (a: Uint32Array) => a.fill(2) });
  try {
    for (const id of [145, 165]) {
      const level = getLevelById(id);
      const state = await prepareStage(level, [], false);
      expect(state, '第 ' + id + ' 关').toBeTruthy();
      expect(state!.movesLeft).toBe(level.moves);
      expect(state!.level.goals).toEqual(level.goals);
      expect(state!.movesUsed).toBe(0);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it('首批候选都失败时自动换盘，保留原关卡和连胜道具', async () => {
  const level = getLevelById(342);
  vi.stubGlobal('crypto', { getRandomValues: (a: Uint32Array) => a.fill(1) });
  try {
    const state = await prepareStage(level, ['rocket', 'bomb', 'rainbow'], true);
    expect(state).toBeTruthy();
    expect(await prepareStage(level, ['rocket', 'bomb', 'rainbow'], true)).toEqual(state);
    expect(state!.level.goals).toEqual(level.goals);
    expect(state!.movesLeft).toBe(level.moves);
    expect(state!.superRainbowActive).toBe(true);
    expect(state!.grid.flat().filter(cell => cell.piece?.kind === 'power')).toHaveLength(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('超时后不继续寻找新候选，也不返回未经验证的盘面', async () => {
  const now = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(1501);
  try {
    expect(await prepareStage(getLevelById(4), [], false)).toBeNull();
  } finally {
    now.mockRestore();
  }
});

it('正式开局可按提示原样重走至通关，不用手动道具或额外步数', async () => {
  const rng = { rngState: 1243456 };
  vi.stubGlobal('crypto', { getRandomValues: (a: Uint32Array) =>
    a.map(() => Math.floor(nextRandom(rng) * 2 ** 32)) });
  try {
    const ids = [...Array.from({ length: 30 }, (_, i) => i + 1), 66, 110, 145, 157, 186, 900, 100005];
    for (const id of ids) {
      for (const bonus of [false, true]) {
        const level = getLevelById(id);
        const state = await prepareStage(level, bonus ? ['rocket', 'bomb', 'rainbow'] : [], bonus);
        expect(state, '第 ' + id + ' 关').toBeTruthy();
        expect(state!.movesLeft).toBe(level.moves);
        expect(state!.movesUsed).toBe(0);
        while (state!.status === 'playing') {
          const { a, b } = stageHint(state!)!;
          const step = a.r === b.r && a.c === b.c ? performTapPower(state!, a) : performSwap(state!, a, b);
          expect(step.valid).toBe(true);
        }
        expect(state!.status).toBe('won');
        expect(state!.movesUsed).toBeLessThanOrEqual(level.moves);
      }
    }
  } finally {
    vi.unstubAllGlobals();
  }
}, 15000);
