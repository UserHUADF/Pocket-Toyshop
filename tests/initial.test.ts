import { describe, expect, it, vi } from 'vitest';
import { initLevel, performSwap } from '../src/core/engine';
import { findMatches } from '../src/core/matcher';
import { LEVELS } from '../src/levels/levels';
import { prepareStage } from '../src/levels/playable';

it.each([
  [0.399, []],
  [0.401, ['copter']],
  [0.649, ['copter']],
  [0.651, ['rocket']],
  [0.799, ['rocket']],
  [0.801, ['rainbow']],
  [0.919, ['rainbow']],
  [0.921, ['bomb']],
] as const)('开局只抽一次赠品，抽值 %f 不覆盖自选道具或教学', async (roll, expected) => {
  const draw = vi.fn((a: Uint32Array) => a.fill(Math.floor(roll * 2 ** 32)));
  vi.stubGlobal('crypto', { getRandomValues: draw });
  try {
    const boosters = ['bomb'] as const;
    const state = (await prepareStage(LEVELS[0], [...boosters], false))!;
    expect(draw).toHaveBeenCalledOnce();
    const powers = state.grid.flat().flatMap(({ piece }) =>
      piece?.kind === 'power' ? [piece.power.replace(/_[hv]$/, '')] : []);
    expect(powers.sort()).toEqual([...boosters, ...expected].sort());
    const step = performSwap(state, ...state.level.tutorial!.arrow!);
    expect(['bomb', 'rainbow']).toContain(step.events.find(e => e.type === 'match_merge')?.created.power);
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('教学关开局', () => {
  it('预设方块与随机方块不会提前成组', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const state = initLevel(LEVELS[0], { seed });
      expect(findMatches(state), `seed=${seed}`).toEqual([]);
    }
  });

  it('无关交换回弹且不消耗步数', () => {
    const state = initLevel(LEVELS[0], { seed: 3 });
    const move = performSwap(state, { r: 6, c: 1 }, { r: 6, c: 2 });
    expect(move.valid).toBe(false);
    expect(state.movesLeft).toBe(LEVELS[0].moves);
  });

  it('预选道具不影响五消合成和双道具教学', () => {
    for (const level of [LEVELS[0], LEVELS[2]]) {
      const state = initLevel(level, {
        seed: 3,
        preBoosters: ['rocket', 'bomb', 'copter', 'rainbow'],
      });
      const result = performSwap(state, ...level.tutorial!.arrow!);
      expect(result.valid).toBe(true);
      if (level.id === 1) {
        expect(result.events).toContainEqual(expect.objectContaining({
          type: 'match_merge',
          created: expect.objectContaining({ power: expect.stringMatching(/^(bomb|rainbow)$/) }),
        }));
      } else {
        expect(result.events).toContainEqual(expect.objectContaining({
          type: 'combo_merge',
          comboKind: 'rocket_bomb',
        }));
      }
    }
  });
});
