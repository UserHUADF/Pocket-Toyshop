import { performSwap, performTapPower } from '../src/core/engine';
import { prepareStage, stageHint } from '../src/levels/playable';
import { nextRandom } from '../src/core/board';
import { describe, expect, it, vi } from 'vitest';
import { getLevelById } from '../src/levels/levels';
import { loadProfile, recordLevelWin, saveProfile } from '../src/meta/store';

describe('连续关卡', () => {
  it('前段略收紧，之后按关号生成并维持可重复的目标', () => {
    expect([1, 2, 3].map(i => getLevelById(i).moves)).toEqual([15, 16, 15]);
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
