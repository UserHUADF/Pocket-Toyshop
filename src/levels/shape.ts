import { createBoardState, hasWallBetween } from '../core/board';
import type { BoardState, LevelConfig } from '../core/types';

// 从上到下每行向内退的格数。两侧同向形成对称轮廓，反向形成错开的台阶。
const edges = [
  '21000012', '21000000', '00000012', '00111100', '00122100',
  '11110000', '00001111', '21001100', '00110012', '21111000',
  '00011112', '11100111', '11000011', '10100101', '10011001',
  '11001100', '00110011', '32100000', '00000123', '10000001',
  '11100012', '21000111', '00110000', '00001100',
];

function fits(layout: string[], walls?: BoardState): boolean {
  const active = (r: number, c: number) => !!layout[r]?.[c] && layout[r][c] !== '#';
  const open = (r: number, c: number, dr: number, dc: number) =>
    active(r + dr, c + dc) && (!walls || !hasWallBetween(walls, { r, c }, { r: r + dr, c: c + dc }));
  const automatic = !layout.some(row => row.includes('S'));
  const columns = new Set<number>();
  for (let r = 0; r < layout.length; r++) {
    let width = 0;
    for (let c = 0; c < layout[r].length; c++) {
      if (!active(r, c)) continue;
      width++;
      const up = open(r, c, -1, 0), down = open(r, c, 1, 0);
      const left = open(r, c, 0, -1), right = open(r, c, 0, 1);
      if ([up, down, left, right].filter(Boolean).length < 2) return false;
      const vertical = (up && (down || open(r - 1, c, -1, 0))) || (down && open(r + 1, c, 1, 0));
      const horizontal = (left && (right || open(r, c - 1, 0, -1))) || (right && open(r, c + 1, 0, 1));
      if (!vertical && !horizontal) return false;

      // 每格都必须是生成口，或能由上方三格之一补充。
      const source = automatic ? !columns.has(c) : layout[r][c] === 'S';
      if (!source && !up && !active(r - 1, c - 1) && !active(r - 1, c + 1)) return false;
      columns.add(c);
    }
    if (width < 3) return false;
  }
  return columns.size === layout[0].length;
}

/** 仅变更内置关卡轮廓，不改动原始关卡或消耗局内随机数。 */
export function shapeLevel(level: LevelConfig, seed: number): LevelConfig {
  const { rows, cols } = level;
  const walls = level.walls?.length ? createBoardState(level, { seed }) : undefined;
  const base = level.layout;
  const locked = base.map(row => [...row].map(ch => ch === 'S' || ch === 'E'));
  for (const items of [level.ice, level.clouds, level.honey, level.carpet, level.crates,
    level.presetPieces, level.tutorial?.arrow, level.tutorial?.highlight]) {
    for (const { r, c } of items ?? []) locked[r][c] = true;
  }
  for (const { r, c, side } of level.walls ?? []) {
    locked[r][c] = true;
    const dr = side === 'top' ? -1 : side === 'bottom' ? 1 : 0;
    const dc = side === 'left' ? -1 : side === 'right' ? 1 : 0;
    locked[r + dr][c + dc] = true;
  }
  for (const { c } of level.drops ?? []) {
    for (const row of locked) row[c] = true;
  }

  // 两侧有星光瓶时，保留直落通道，只延伸内侧的凹槽。
  const sideLanes = level.drops?.some(d => d.c === 0 || d.c === cols - 1);
  const maxCut = sideLanes ? 3 : level.drops || level.difficulty === 'hard' ? 6 : rows + 1;
  const choices = new Map<string, string[]>();
  for (const edge of edges) {
    for (const reverse of [false, true]) {
      let cut = 0;
      const layout = base.map((line, r) => {
        const cells = [...line];
        const i = Math.round(r * (edge.length - 1) / (rows - 1));
        for (const right of [false, true]) {
          const depth = Number(edge[right && reverse ? edge.length - 1 - i : i]);
          for (let d = 0; d < depth; d++) {
            const offset = sideLanes ? 1 : d;
            const c = right ? cols - 1 - offset : offset;
            if (locked[r][c]) break;
            if (cells[c] !== '#') cut++;
            cells[c] = '#';
            if (sideLanes) break;
          }
        }
        return cells.join('');
      });
      if (cut < (sideLanes ? 2 : 4) || cut > maxCut || !fits(layout, walls)) continue;
      choices.set(layout.join('/'), layout);
    }
  }

  const layouts = [...choices.values()];
  if (!layouts.length) return level;
  const index = ((seed >>> 0) + level.id * 7) % layouts.length;
  return { ...level, layout: layouts[index] };
}
