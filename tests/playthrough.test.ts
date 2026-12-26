import { describe, expect, it } from 'vitest';
import {
  addExtraMoves,
  initLevel,
  performSwap,
  performTapPower,
  runBonusFinale,
  useGloveTool,
  useHammerTool,
  useShuffleTool,
} from '../src/core/engine';
import { findBestHint } from '../src/core/matcher';
import { LEVELS } from '../src/levels/levels';
import {
  EXTRA_MOVES_PRICE,
  getStreakBonus,
  loadProfile,
  recordLevelLoss,
  recordLevelWin,
} from '../src/meta/store';

/** 模拟真实玩家用 findBestHint 自动游玩一局直到过关或步数用完 */
function playMatchWithBot(
  levelIndex: number,
  options?: { seed?: number; superRainbow?: boolean; useToolsWhenLow?: boolean },
) {
  const level = LEVELS[levelIndex];
  const state = initLevel(level, {
    seed: options?.seed ?? (level.id * 997 + 17),
    superRainbow: options?.superRainbow,
  });

  let stepsPlayed = 0;
  let totalEvents = 0;
  let comboCount = 0;

  while (state.status === 'playing' && stepsPlayed < 80) {
    const hint = findBestHint(state);
    if (!hint) {
      // 兜底重排
      const shuf = useShuffleTool(state);
      if (!shuf.valid) break;
      continue;
    }

    const res =
      hint.a.r === hint.b.r && hint.a.c === hint.b.c
        ? performTapPower(state, hint.a)
        : performSwap(state, hint.a, hint.b);

    expect(res.valid).toBe(true);
    stepsPlayed++;
    totalEvents += res.events.length;
    if (res.events.some(e => e.type === 'combo_merge')) comboCount++;
  }

  let bonusScore = 0;
  if (state.status === 'won') {
    const bonus = runBonusFinale(state);
    expect(bonus.valid).toBe(true);
    expect(state.movesLeft).toBe(0);
    bonusScore = bonus.scoreGained;
  }

  return {
    state,
    stepsPlayed,
    totalEvents,
    comboCount,
    bonusScore,
  };
}

describe('端到端整体游玩流程与平衡性仿真测试', () => {
  it('第 1~3 关教学关与双道具组合开局流程顺畅且可顺利通关', () => {
    // 第 1 关：按箭头交换，恰好五消并合成炸弹或彩球
    const lvl1 = LEVELS[0];
    const s1 = initLevel(lvl1, { seed: 101 });
    const [a1, b1] = lvl1.tutorial!.arrow!;
    const firstMove = performSwap(s1, a1, b1);
    expect(firstMove.valid).toBe(true);
    const mergeEv = firstMove.events.find(e => e.type === 'match_merge');
    expect(mergeEv?.cells).toHaveLength(5);
    expect(mergeEv).toMatchObject({ target: b1, created: { power: expect.stringMatching(/^(bomb|rainbow)$/) } });

    // 跑完整第 1 关
    const r1 = playMatchWithBot(0, { seed: 202 });
    expect(r1.state.status).toBe('won');
    expect(r1.state.score).toBeGreaterThan(200);

    // 第 2 关（木箱 + 小直升机）：测试常规消除 + 小锤子 + 手套 + 重排 + 打通关
    const s2 = initLevel(LEVELS[1], { seed: 303 });
    const beforeMoves = s2.movesLeft;
    // 敲碎一个木箱不耗步
    const ham = useHammerTool(s2, { r: 2, c: 2 });
    expect(ham.valid).toBe(true);
    expect(s2.movesLeft).toBe(beforeMoves);
    expect(s2.grid[2][2].blocker).toBeNull();
    // 手套强制交换不耗步
    const glv = useGloveTool(s2, { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(glv.valid).toBe(true);
    expect(s2.movesLeft).toBe(beforeMoves);
    // 重排不耗步
    const shuf = useShuffleTool(s2);
    expect(shuf.valid).toBe(true);
    expect(s2.movesLeft).toBe(beforeMoves);

    // 第 3 关：直接互换中央 TNT 炸弹 + 火箭触发 3×3 超级十字激光！
    const lvl3 = LEVELS[2];
    const s3 = initLevel(lvl3, { seed: 404 });
    const [a3, b3] = lvl3.tutorial!.arrow!;
    const comboRes = performSwap(s3, a3, b3);
    expect(comboRes.valid).toBe(true);
    const rocketEv = comboRes.events.find(e => e.type === 'rocket_fire');
    expect(rocketEv && rocketEv.type === 'rocket_fire' ? rocketEv.bandWidth : 0).toBe(3);
  });

  it('全部 20 关完整模拟游玩零崩溃、零死循环', () => {
    let wins = 0;

    for (let i = 0; i < LEVELS.length; i++) {
      let lvlWins = 0;
      let avgRem = 0;
      const trials = 6;
      for (let t = 0; t < trials; t++) {
        const run = playMatchWithBot(i, { seed: (i + 1) * 773 + t * 53 });
        expect(['won', 'lost']).toContain(run.state.status);
        expect(run.stepsPlayed).toBeGreaterThan(0);
        expect(run.totalEvents).toBeGreaterThan(0);
        if (run.state.status === 'won') lvlWins++;
        avgRem += run.state.goals.reduce((acc, g) => acc + Math.max(0, g.target - g.current), 0);
        if (t === 0 && run.state.status === 'lost') {
          addExtraMoves(run.state, 5);
          expect(run.state.status).toBe('playing');
          expect(run.state.movesLeft).toBe(5);
        }
      }
      if ([5, 12, 17].includes(LEVELS[i].id)) expect(lvlWins).toBeGreaterThan(0);
      if (lvlWins > 0) wins++;
    }

    // 普通提示机器人至少能直接打通 14 关
    expect(wins).toBeGreaterThanOrEqual(14);
  });

  it('星图按最高星级累计，保留连胜、解锁与金币奖励', () => {
    const profile = loadProfile();
    expect(profile.coins).toBe(500);
    expect(profile.stars).toBe(0);
    expect(profile.unlockedLevel).toBe(1);

    for (let i = 0; i < LEVELS.length; i++) {
      const lvl = LEVELS[i];
      const reward = recordLevelWin(profile, lvl, 3200, 7);
      expect(reward.starsEarned).toBe(3);
      expect(reward.coinsEarned).toBeGreaterThan(80);

      const streak = getStreakBonus(profile.winStreak);
      if (profile.winStreak >= 5) {
        expect(streak.superRainbow).toBe(true);
      }
    }
    expect(profile.unlockedLevel).toBe(21);
    expect(profile.winStreak).toBe(20);

    expect(profile.stars).toBe(60);
    expect(recordLevelWin(profile, LEVELS[0], 100, 1).gainedStars).toBe(0);
    expect(profile.stars).toBe(60);
    expect(profile.coins).toBeGreaterThan(EXTRA_MOVES_PRICE);
    recordLevelLoss(profile);
    expect(profile.winStreak).toBe(0);
    expect(getStreakBonus(profile.winStreak).superRainbow).toBe(false);
  });
});
