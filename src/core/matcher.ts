import {
  BoardState,
  ColorId,
  Pos,
  PowerType,
  posKey,
  parsePosKey,
} from './types';
import {
  canPieceMove,
  createsMatchAt,
  getCell,
  getMatchableColor,
  hasWallBetween,
  isPower,
} from './board';

export interface MatchGroup {
  color: ColorId;
  cells: Pos[];
  power: PowerType | null;
  spawnPos: Pos;
}

interface RawShape {
  color: ColorId;
  cells: string[];
  kind: 'h_line' | 'v_line' | 'square';
  length: number;
}

/** 扫描整个棋盘上的所有水平线、垂直线与 2×2 田字格，并合并重叠同色分量 */
export function findMatches(state: BoardState, moved: Pos[] = []): MatchGroup[] {
  const { rows, cols, grid } = state;
  const shapes: RawShape[] = [];

  // 1. 水平连线（不跨越隔墙）
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const color = getMatchableColor(grid[r][c]);
      if (color === null) {
        c++;
        continue;
      }
      const line: string[] = [posKey(r, c)];
      let end = c;
      while (
        end + 1 < cols &&
        !hasWallBetween(state, { r, c: end }, { r, c: end + 1 }) &&
        getMatchableColor(grid[r][end + 1]) === color
      ) {
        end++;
        line.push(posKey(r, end));
      }
      if (line.length >= 3) {
        shapes.push({ color, cells: line, kind: 'h_line', length: line.length });
      }
      c = end + 1;
    }
  }

  // 2. 垂直连线（不跨越隔墙）
  for (let c = 0; c < cols; c++) {
    let r = 0;
    while (r < rows) {
      const color = getMatchableColor(grid[r][c]);
      if (color === null) {
        r++;
        continue;
      }
      const line: string[] = [posKey(r, c)];
      let end = r;
      while (
        end + 1 < rows &&
        !hasWallBetween(state, { r: end, c }, { r: end + 1, c }) &&
        getMatchableColor(grid[end + 1][c]) === color
      ) {
        end++;
        line.push(posKey(end, c));
      }
      if (line.length >= 3) {
        shapes.push({ color, cells: line, kind: 'v_line', length: line.length });
      }
      r = end + 1;
    }
  }

  // 3. 2×2 田字格（内部 4 条边均无隔墙）
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const color = getMatchableColor(grid[r][c]);
      if (color === null) continue;
      if (
        getMatchableColor(grid[r][c + 1]) === color &&
        getMatchableColor(grid[r + 1][c]) === color &&
        getMatchableColor(grid[r + 1][c + 1]) === color &&
        !hasWallBetween(state, { r, c }, { r, c: c + 1 }) &&
        !hasWallBetween(state, { r, c }, { r: r + 1, c }) &&
        !hasWallBetween(state, { r: r + 1, c }, { r: r + 1, c: c + 1 }) &&
        !hasWallBetween(state, { r, c: c + 1 }, { r: r + 1, c: c + 1 })
      ) {
        shapes.push({
          color,
          cells: [
            posKey(r, c),
            posKey(r, c + 1),
            posKey(r + 1, c),
            posKey(r + 1, c + 1),
          ],
          kind: 'square',
          length: 4,
        });
      }
    }
  }

  if (shapes.length === 0) return [];

  // 4. 合并相交的同色形状
  const merged: Array<{
    color: ColorId;
    cellSet: Set<string>;
    shapes: RawShape[];
  }> = [];

  for (const s of shapes) {
    const overlappingIndices: number[] = [];
    for (let i = 0; i < merged.length; i++) {
      if (merged[i].color !== s.color) continue;
      if (s.cells.some(k => merged[i].cellSet.has(k))) {
        overlappingIndices.push(i);
      }
    }
    if (overlappingIndices.length === 0) {
      merged.push({
        color: s.color,
        cellSet: new Set(s.cells),
        shapes: [s],
      });
    } else {
      const primary = merged[overlappingIndices[0]];
      for (const k of s.cells) primary.cellSet.add(k);
      primary.shapes.push(s);
      for (let j = overlappingIndices.length - 1; j >= 1; j--) {
        const other = merged.splice(overlappingIndices[j], 1)[0];
        for (const k of other.cellSet) primary.cellSet.add(k);
        primary.shapes.push(...other.shapes);
      }
    }
  }

  // 5. 为每个合并组判定合成道具与落点
  const movedKeys = moved.map(p => posKey(p.r, p.c));

  return merged.map(group => {
    const hasLine5 = group.shapes.some(
      s => (s.kind === 'h_line' || s.kind === 'v_line') && s.length >= 5,
    );
    const hasHLine = group.shapes.some(s => s.kind === 'h_line');
    const hasVLine = group.shapes.some(s => s.kind === 'v_line');
    const hLine4 = group.shapes.find(s => s.kind === 'h_line' && s.length === 4);
    const vLine4 = group.shapes.find(s => s.kind === 'v_line' && s.length === 4);
    const hasSquare = group.shapes.some(s => s.kind === 'square');

    let power: PowerType | null = null;
    if (hasLine5) {
      power = state.superRainbowActive ? 'super_rainbow' : 'rainbow';
    } else if (hasHLine && hasVLine) {
      // T 形、L 形、十字形
      power = 'bomb';
    } else if (hLine4 || vLine4) {
      power = hLine4 ? 'rocket_h' : 'rocket_v';
    } else if (hasSquare) {
      power = 'copter';
    }

    const cells = [...group.cellSet].map(parsePosKey);

    // 优先选择玩家主动交换的无冰罩格子作为道具生成点
    let spawnPos: Pos | null = null;
    for (const mk of movedKeys) {
      if (group.cellSet.has(mk)) {
        const p = parsePosKey(mk);
        const cell = getCell(state, p.r, p.c);
        if (cell && !cell.overlay) {
          spawnPos = p;
          break;
        }
      }
    }
    if (!spawnPos) {
      const freeCells = cells.filter(p => !getCell(state, p.r, p.c)?.overlay);
      const pool = freeCells.length > 0 ? freeCells : cells;
      spawnPos = pool[Math.floor(pool.length / 2)];
    }

    return {
      color: group.color,
      cells,
      power,
      spawnPos,
    };
  });
}

export interface HintMove {
  a: Pos;
  b: Pos;
  score: number;
  reason: 'combo' | 'power_create' | 'match' | 'power_tap';
}

/**
 * 寻找最佳可行提示：
 * 双道具交换 > 彩虹/炸弹/火箭/飞机合成 > 普通匹配 > 单击道具
 */
export function findBestHint(state: BoardState): HintMove | null {
  const { rows, cols, grid } = state;
  const presetMatch = findMatches(state).length > 0;
  const pending = state.goals.filter(g => g.current < g.target);
  const needsColor = (color: ColorId) => pending.some(g => g.type === 'animal' && g.color === color);
  const layingFloor = pending.some(g => g.type === 'carpet');
  let best: HintMove | null = null;

  const consider = (move: HintMove) => {
    if (!best || move.score > best.score) best = move;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ca = grid[r][c];
      if (!canPieceMove(ca)) continue;

      // 单击道具作为兜底选项
      if (isPower(ca.piece)) {
        consider({
          a: { r, c },
          b: { r, c },
          score: 15,
          reason: 'power_tap',
        });
      }

      for (const [nr, nc] of [
        [r, c + 1],
        [r + 1, c],
      ]) {
        const cb = getCell(state, nr, nc);
        if (!cb || !canPieceMove(cb)) continue;
        if (hasWallBetween(state, { r, c }, { r: nr, c: nc })) continue;

        const pa = ca.piece!;
        const pb = cb.piece!;

        // 1. 双道具组合
        if (isPower(pa) && isPower(pb)) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: 120,
            reason: 'combo',
          });
          continue;
        }

        // 2. 彩虹球与普通动物交换
        if (
          (isPower(pa) && (pa.power === 'rainbow' || pa.power === 'super_rainbow') && pb.kind === 'animal') ||
          (isPower(pb) && (pb.power === 'rainbow' || pb.power === 'super_rainbow') && pa.kind === 'animal')
        ) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: pa.kind === 'animal' && needsColor(pa.color) ||
              pb.kind === 'animal' && needsColor(pb.color) ? 115 : 105,
            reason: 'combo',
          });
          continue;
        }

        // 3. 普通道具与普通块交换（也合法）
        if (isPower(pa) || isPower(pb)) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: 22,
            reason: 'power_tap',
          });
          continue;
        }

        // 4. 异色动物互换，或动物和无颜色的掉落收集物互换。
        if (getMatchableColor(ca) !== getMatchableColor(cb)) {
          ca.piece = pb;
          cb.piece = pa;
          // 静止盘面只有交换的两端可能产生新匹配。
          const match = presetMatch || (pb.kind === 'animal' && createsMatchAt(state, r, c, pb.color)) ||
            (pa.kind === 'animal' && createsMatchAt(state, nr, nc, pa.color));
          const groups = match ? findMatches(state, [{ r, c }, { r: nr, c: nc }]) : [];
          ca.piece = pa;
          cb.piece = pb;

          if (groups.length > 0) {
            let moveScore = 30;
            let hasPower = false;
            for (const g of groups) {
              moveScore += g.cells.length * 4;
              if (needsColor(g.color)) moveScore += 6;
              if (g.cells.some(p => grid[p.r][p.c].overlay)) moveScore += 5;
              if (layingFloor && g.cells.some(p => grid[p.r][p.c].underlay) &&
                g.cells.some(p => !grid[p.r][p.c].underlay)) moveScore += 10;
              if (g.power === 'rainbow' || g.power === 'super_rainbow') {
                moveScore += 75;
                hasPower = true;
              } else if (g.power === 'bomb') {
                moveScore += 60;
                hasPower = true;
              } else if (g.power === 'rocket_h' || g.power === 'rocket_v') {
                moveScore += 50;
                hasPower = true;
              } else if (g.power === 'copter') {
                moveScore += 45;
                hasPower = true;
              }
            }
            consider({
              a: { r, c },
              b: { r: nr, c: nc },
              score: moveScore,
              reason: hasPower ? 'power_create' : 'match',
            });
          }
        }
      }
    }
  }

  return best;
}
