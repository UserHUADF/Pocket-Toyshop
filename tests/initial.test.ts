import { describe, expect, it } from 'vitest';
import { initLevel, performSwap } from '../src/core/engine';
import { findMatches } from '../src/core/matcher';
import { LEVELS } from '../src/levels/levels';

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

  it('预选道具不影响火箭合成和双道具教学', () => {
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
          created: expect.objectContaining({ power: 'rocket_h' }),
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
