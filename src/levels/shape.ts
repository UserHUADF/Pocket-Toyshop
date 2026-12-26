import { createBoardState, dialCorners, hasWallBetween } from '../core/board';
import type { BoardState, LevelConfig } from '../core/types';

// 每行或每列向内退的格数。两侧同向形成对称轮廓，反向形成错开的台阶。
const edges = [
  '21000012', '21000000', '00000012', '00111100', '00122100',
  '11110000', '00001111', '21001100', '00110012', '21111000',
  '00011112', '11100111', '11000011', '10100101', '10011001',
  '11001100', '00110011', '32100000', '00000123', '10000001',
  '11100012', '21000111', '00110000', '00001100',
  // 宽肩、收腰、长阶梯和偏心的双翼。
  '22100122', '22000022', '22011022', '22110011', '11001122', '21100112',
  '00222200', '01222210', '00233200', '00133100', '00122200', '00222100',
  '32211000', '00011223', '22211000', '00011222', '22110000', '00001122',
  '22001100', '00110022', '00220022', '22002200', '21002211', '11220012',
  '11222200', '00222211', '22000222', '22200022', '22100221', '12200212',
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
export function shapeLevel(template: LevelConfig, seed: number): LevelConfig {
  const level = structuredClone(template);
  // 横屏两侧各添一列，整行生成口和出口延伸到新边界。
  level.cols += 2;
  level.layout = level.layout.map(row => {
    const edge = row[0] === 'S' || row[0] === 'E' ? row[0] : '.';
    return edge + row + edge;
  });
  const fixed = [level.ice, level.clouds, level.honey, level.carpet, level.crates,
    level.presetPieces, level.tutorial?.arrow, level.tutorial?.highlight];
  for (const items of [...fixed, level.walls, level.drops]) {
    for (const p of items ?? []) p.c++;
  }

  const { rows, cols } = level;
  const walls = level.walls?.length ? createBoardState(level, { seed }) : undefined;
  const base = level.layout;
  const locked = base.map(row => [...row].map(ch => ch === 'S' || ch === 'E'));
  for (const items of fixed) {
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

  const baseArea = base.join('').replaceAll('#', '').length;
  // 7×9、7×10、8×10 分别以 46、50、56 格为中心选择轮廓。
  const target = Math.round(rows * cols * .56) + 11;
  const choices = new Map<string, { layout: string[]; distance: number }>();
  for (const edge of edges) {
    for (const vertical of [false, true]) {
      if (vertical && level.drops) continue;
      const length = vertical ? cols : rows;
      const width = vertical ? rows : cols;
      for (const reverse of [false, true]) {
        const cells = base.map(line => [...line]);
        let cut = 0;
        for (let k = 0; k < length; k++) {
          const i = Math.round(k * (edge.length - 1) / (length - 1));
          for (const end of [false, true]) {
            const depth = Number(edge[end && reverse ? edge.length - 1 - i : i]);
            for (let d = 0; d < depth; d++) {
              const j = end ? width - 1 - d : d;
              const r = vertical ? j : k;
              const c = vertical ? k : j;
              if (locked[r][c]) break;
              if (cells[r][c] !== '#') cut++;
              cells[r][c] = '#';
            }
          }
        }
        const layout = cells.map(row => row.join(''));
        const key = layout.join('/');
        if (choices.has(key) || !fits(layout, walls)) continue;
        choices.set(key, { layout, distance: Math.abs(baseArea - cut - target) });
      }
    }
  }

  // 在接近目标面积的轮廓中抽取。运送关保留全部出口，允许多留几格。
  const layouts = [...choices.values()].sort((a, b) => a.distance - b.distance).slice(0, 24);
  const candidates = layouts.filter(({ distance }, i) => i < 4 || distance <= 3);
  if (candidates.length) {
    const index = ((seed >>> 0) + level.id * 7) % candidates.length;
    level.layout = candidates[index].layout;
  }

  // 每章的第 1、3 关挑选靠近中心的完整空地，不改轮廓或消耗掉落随机数。
  if (level.id >= 6 && (level.id % 5 === 1 || level.id % 5 === 3)) {
    const forbidden = [...level.crates ?? [], ...level.ice ?? [], ...level.clouds ?? [], ...level.honey ?? []];
    let best = Infinity;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const distance = Math.abs(r + 1 - rows / 2) + Math.abs(c + 1 - cols / 2);
      if (distance >= best) continue;
      const ring = dialCorners({ r, c });
      if (ring.some((p, i) => level.layout[p.r][p.c] !== '.'
        || forbidden.some(q => q.r === p.r && q.c === p.c)
        || (walls && hasWallBetween(walls, p, ring[(i + 1) % 4])))) continue;
      best = distance;
      level.dials = [{ r, c }];
    }
  }
  return level;
}
