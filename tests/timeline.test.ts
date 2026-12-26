import { expect, it } from 'vitest';
import { initLevel } from '../src/core/engine';
import { getLevelById } from '../src/levels/levels';
import type { GameEvent } from '../src/core/types';
import { MotionTrack } from '../src/render/timeline';

it('转盘先动，只在后续动作碰到占用格时等，并在上一手释放该格时接续', async () => {
  const { grid } = initLevel(getLevelById(1), { seed: 1 });
  const [a, b, c, d, e, f] = grid[2];
  const first = new MotionTrack([
    { type: 'hammer_hit', pos: a },
    { type: 'hammer_hit', pos: a },
    { type: 'hammer_hit', pos: b },
  ], grid, new Set());
  const turn: GameEvent = { type: 'turn', cells: [c, d, e, f] };
  const hit: GameEvent = { type: 'hammer_hit', pos: a };
  const second = new MotionTrack([turn, hit], grid, new Set([first]));
  expect(second.waits.has(turn)).toBe(false);
  const blocked = second.waits.get(hit)!;
  expect(blocked.size).toBe(1);
  let free = false;
  const resume = Promise.all(blocked).then(() => { free = true; });
  first.releaseThrough(0);
  await Promise.resolve();
  expect(free).toBe(false);
  expect(first.holds(a)).toBe(true);
  first.releaseThrough(1);
  await resume;
  expect(first.holds(a)).toBe(false);
  expect(first.holds(b)).toBe(true);
  expect(second.holds(a)).toBe(true);
  second.releaseThrough(0);
  expect(second.holds(d)).toBe(false);
});

it('回旋镖飞过的格子保持可操作，等待同一批次的多个命中点只等一次', async () => {
  const { grid } = initLevel(getLevelById(1), { seed: 1 });
  const [a, b, c] = grid[2];
  const fly = new MotionTrack([
    { type: 'copter_launch', origin: a, flights: [{ id: 1, from: a, to: c }] },
  ], grid, new Set());
  const hit: GameEvent = { type: 'turn', cells: [a, b, c, grid[2][3]] };
  const next = new MotionTrack([hit], grid, new Set([fly]));
  expect(fly.holds(b)).toBe(false);
  expect(next.waits.get(hit)?.size).toBe(1);
  fly.releaseThrough(Infinity);
  await Promise.all(next.waits.get(hit)!);
  expect(fly.holds(a)).toBe(false);
});
