import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/levels/levels';
import { initLevel } from '../src/core/engine';
import { findBestHint } from '../src/core/matcher';
import { loadProfile, saveProfile } from '../src/meta/store';

describe('20 关精品关卡完整性检查', () => {
  it('共有 20 关且 ID 连续从 1 到 20', () => {
    expect(LEVELS.length).toBe(20);
    LEVELS.forEach((lvl, idx) => {
      expect(lvl.id).toBe(idx + 1);
    });
  });

  it.each(LEVELS)('第 $id 关（$name）能合法初始化且开局存在可行步', level => {
    expect(level.layout.length).toBe(level.rows);
    for (const row of level.layout) {
      expect(row.length).toBe(level.cols);
    }
    const state = initLevel(level, { seed: level.id * 131 });
    expect(state.goals.length).toBeGreaterThan(0);
    for (const g of state.goals) {
      expect(g.target).toBeGreaterThan(0);
      expect(g.current).toBeLessThan(g.target);
    }
    expect(findBestHint(state)).not.toBeNull();
  });

  it('旧存档保留解锁、星级和道具，去掉建设数据', () => {
    const saved = new Map([['cloudpop_township_profile_v2', JSON.stringify({
      unlockedLevel: 4, levelStars: { 1: 3, 2: 2, 3: 1 }, stars: 0, coins: 321,
      tools: { hammer: 1 }, soundEnabled: false, completedTownTasks: ['path'],
    })]]);
    vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
    try {
      const profile = loadProfile();
      expect(profile).toMatchObject({ unlockedLevel: 4, stars: 6, coins: 321, tools: { hammer: 1 }, soundEnabled: false });
      expect(profile).not.toHaveProperty('completedTownTasks');
      profile.coins++;
      saveProfile(profile);
      expect(loadProfile().coins).toBe(322);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
