import {
  AnimalPiece,
  BoardState,
  Cell,
  ColorId,
  GoalState,
  LevelConfig,
  Piece,
  Pos,
  PowerPiece,
  PowerType,
  PreBoosterType,
  goalKeyOf,
} from './types';

/** 确定性可设种子的轻量 PRNG (Mulberry32)，既可用于正式游玩，也方便单测可复现 */
export function nextRandom(state: Pick<BoardState, 'rngState'>): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pickRandom<T>(state: BoardState, list: readonly T[]): T {
  return list[Math.floor(nextRandom(state) * list.length)];
}

export function allocId(state: BoardState): number {
  return state.nextPieceId++;
}

export function inBounds(state: BoardState, r: number, c: number): boolean {
  return r >= 0 && r < state.rows && c >= 0 && c < state.cols;
}

export function getCell(state: BoardState, r: number, c: number): Cell | null {
  if (!inBounds(state, r, c)) return null;
  return state.grid[r][c];
}

export function isActiveCell(state: BoardState, r: number, c: number): boolean {
  const cell = getCell(state, r, c);
  return cell !== null && cell.active;
}

export function isPower(piece: Piece | null): piece is PowerPiece {
  return piece !== null && piece.kind === 'power';
}

export function isAnimal(piece: Piece | null): piece is AnimalPiece {
  return piece !== null && piece.kind === 'animal';
}

/** 两个相邻格之间是否被隔墙挡住 */
export function hasWallBetween(state: BoardState, a: Pos, b: Pos): boolean {
  const ca = getCell(state, a.r, a.c);
  const cb = getCell(state, b.r, b.c);
  if (!ca || !cb) return true;
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  if (Math.abs(dr) + Math.abs(dc) !== 1) return true;
  if (dr === -1) return Boolean(ca.walls.top || cb.walls.bottom);
  if (dr === 1) return Boolean(ca.walls.bottom || cb.walls.top);
  if (dc === -1) return Boolean(ca.walls.left || cb.walls.right);
  return Boolean(ca.walls.right || cb.walls.left);
}

/** 该格内的 piece 是否可以主动交换或受重力移动 */
export function canPieceMove(cell: Cell): boolean {
  if (!cell.active) return false;
  if (!cell.piece) return false;
  if (cell.blocker) return false;
  if (cell.overlay) return false;
  return true;
}

// 从左上起按顺时针取格，预览、实际转动和动画共用同一顺序。
export function dialCorners({ r, c }: Pos): Pos[] {
  return [{ r, c }, { r, c: c + 1 }, { r: r + 1, c: c + 1 }, { r: r + 1, c }];
}

export function dialCells(state: BoardState, key: Pos): Cell[] | null {
  if (!state.level.dials?.some(p => p.r === key.r && p.c === key.c)) return null;
  const corners = dialCorners(key);
  const cells: Cell[] = [];
  for (const [i, p] of corners.entries()) {
    const cell = getCell(state, p.r, p.c);
    if (!cell || !canPieceMove(cell) || hasWallBetween(state, p, corners[(i + 1) % 4])) return null;
    cells.push(cell);
  }
  return cells;
}

/** 该格是否可以作为掉落的目标空位 */
export function isFallEmpty(cell: Cell): boolean {
  return cell.active && !cell.blocker && !cell.piece && !cell.overlay;
}

/** 该格能否参与同色三消匹配（有冰罩覆盖的动物也可以参与匹配！） */
export function getMatchableColor(cell: Cell): ColorId | null {
  if (!cell.active || cell.blocker) return null;
  if (cell.piece && cell.piece.kind === 'animal') return cell.piece.color;
  return null;
}

/** 克隆当前棋盘状态（用于预测、提示或调试回滚） */
export function cloneGrid(grid: Cell[][]): Cell[][] {
  return grid.map(row =>
    row.map(cell => ({
      ...cell,
      underlay: cell.underlay ? { ...cell.underlay } : null,
      piece: cell.piece ? { ...cell.piece } : null,
      blocker: cell.blocker ? { ...cell.blocker } : null,
      overlay: cell.overlay ? { ...cell.overlay } : null,
      walls: { ...cell.walls },
    })),
  );
}

export function createBoardState(
  level: LevelConfig,
  options?: {
    seed?: number;
    preBoosters?: PreBoosterType[];
    superRainbow?: boolean;
  },
): BoardState {
  const rows = level.rows;
  const cols = level.cols;
  const grid: Cell[][] = [];

  let hasExplicitSpawner = false;
  let hasExplicitExit = false;
  for (let r = 0; r < rows; r++) {
    const line = level.layout[r] ?? '.'.repeat(cols);
    if (line.includes('S')) hasExplicitSpawner = true;
    if (line.includes('E')) hasExplicitExit = true;
  }

  for (let r = 0; r < rows; r++) {
    const line = level.layout[r] ?? '.'.repeat(cols);
    const rowCells: Cell[] = [];
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '.';
      const active = ch !== '#' && ch !== ' ';
      rowCells.push({
        r,
        c,
        active,
        spawner: active && ch === 'S',
        exit: active && ch === 'E',
        underlay: null,
        piece: null,
        blocker: null,
        overlay: null,
        walls: {},
      });
    }
    grid.push(rowCells);
  }

  // 若未显式标生成口，则每列最上方的有效格为生成口
  if (!hasExplicitSpawner) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (grid[r][c].active) {
          grid[r][c].spawner = true;
          break;
        }
      }
    }
  }

  // 若未显式标掉落出口，则每列最下方的有效格为出口
  if (!hasExplicitExit) {
    for (let c = 0; c < cols; c++) {
      for (let r = rows - 1; r >= 0; r--) {
        if (grid[r][c].active) {
          grid[r][c].exit = true;
          break;
        }
      }
    }
  }

  const seed = options?.seed ?? ((Date.now() ^ (level.id * 2654435761)) >>> 0);
  const state: BoardState = {
    level,
    rows,
    cols,
    grid,
    movesLeft: level.moves,
    movesUsed: 0,
    moveGiftReady: false,
    moveGiftsOffered: 0,
    moveGiftSeed: seed,
    score: 0,
    goals: [],
    nextPieceId: 1,
    superRainbowActive: Boolean(options?.superRainbow),
    status: 'playing',
    honeyHitThisTurn: false,
    rngState: seed,
  };

  // 放置隔墙
  if (level.walls) {
    for (const w of level.walls) {
      const cell = getCell(state, w.r, w.c);
      if (cell && cell.active) cell.walls[w.side] = true;
    }
  }

  // 放置初始木地板
  if (level.carpet) {
    for (const p of level.carpet) {
      const cell = getCell(state, p.r, p.c);
      if (cell && cell.active) cell.underlay = { type: 'carpet' };
    }
  }

  // 放置木箱、云团、蜂蜜
  if (level.crates) {
    for (const cr of level.crates) {
      const cell = getCell(state, cr.r, cr.c);
      if (cell && cell.active) {
        cell.blocker = { type: 'crate', hp: cr.hp, maxHp: cr.hp };
      }
    }
  }
  if (level.clouds) {
    for (const cl of level.clouds) {
      const cell = getCell(state, cl.r, cl.c);
      if (cell && cell.active && !cell.blocker) {
        cell.blocker = { type: 'cloud', hp: cl.hp, maxHp: cl.hp };
      }
    }
  }
  if (level.honey) {
    for (const h of level.honey) {
      const cell = getCell(state, h.r, h.c);
      if (cell && cell.active && !cell.blocker) {
        cell.blocker = { type: 'honey', hp: 1, maxHp: 1 };
      }
    }
  }

  // 放置表层冰晶
  if (level.ice) {
    for (const ic of level.ice) {
      const cell = getCell(state, ic.r, ic.c);
      if (cell && cell.active && !cell.blocker) {
        cell.overlay = { type: 'ice', hp: ic.hp, maxHp: ic.hp };
      }
    }
  }

  // 放置掉落收集物
  if (level.drops) {
    for (const d of level.drops) {
      const cell = getCell(state, d.r, d.c);
      if (cell && cell.active && !cell.blocker) {
        cell.piece = { id: allocId(state), kind: 'drop', dropType: d.dropType };
      }
    }
  }

  // 放置预置动物或道具（教学关/特色开局）
  const presetSet = new Set<string>();
  if (level.presetPieces) {
    for (const p of level.presetPieces) {
      const cell = getCell(state, p.r, p.c);
      if (!cell || !cell.active || cell.blocker) continue;
      if (p.kind === 'animal') {
        cell.piece = { id: allocId(state), kind: 'animal', color: p.color };
      } else {
        const power: PowerType =
          p.power === 'rainbow' && state.superRainbowActive ? 'super_rainbow' : p.power;
        cell.piece = { id: allocId(state), kind: 'power', power };
      }
      presetSet.add(`${p.r},${p.c}`);
    }
  }

  // 用无初始消除的颜色填充其余空白格
  fillInitialAnimals(state, presetSet);

  // 投放开局前预选/连胜道具
  if (options?.preBoosters && options.preBoosters.length > 0) {
    const candidates: Cell[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        if (
          cell.active &&
          !cell.blocker &&
          !cell.overlay &&
          cell.piece?.kind === 'animal' &&
          !presetSet.has(`${r},${c}`)
        ) {
          candidates.push(cell);
        }
      }
    }
    for (const b of options.preBoosters) {
      if (candidates.length === 0) break;
      const idx = Math.floor(nextRandom(state) * candidates.length);
      const cell = candidates.splice(idx, 1)[0];
      let power: PowerType;
      if (b === 'rocket') power = nextRandom(state) < 0.5 ? 'rocket_h' : 'rocket_v';
      else if (b === 'bomb') power = 'bomb';
      else if (b === 'copter') power = 'copter';
      else power = state.superRainbowActive ? 'super_rainbow' : 'rainbow';
      cell.piece = { id: allocId(state), kind: 'power', power };
    }
  }

  // 初始化关卡目标计数
  state.goals = computeInitialGoals(state, level);
  return state;
}

/** 起点按传入颜色计算，填色和重排时它还可能是空格。 */
export function connectedColorGroup(state: BoardState, start: Cell, color: ColorId): Set<Cell> {
  const group = new Set([start]);
  for (const cell of group) {
    const { r, c } = cell;
    for (const next of [state.grid[r - 1]?.[c], state.grid[r + 1]?.[c], state.grid[r][c - 1], state.grid[r][c + 1]]) {
      if (next && !group.has(next) && getMatchableColor(next) === color && !hasWallBetween(state, cell, next)) {
        group.add(next);
      }
    }
  }
  return group;
}

export function createsMatchAt(state: BoardState, r: number, c: number, color: ColorId): boolean {
  return isMatchingGroup(state, connectedColorGroup(state, state.grid[r][c], color), color);
}

export function isMatchingGroup(state: BoardState, group: Set<Cell>, color: ColorId): boolean {
  if (group.size >= 6) return true;
  if (group.size < 3) return false;
  for (const { r, c } of group) {
    if (hasLineOrSquareAt(state, r, c, color)) return true;
  }
  return false;
}

function hasLineOrSquareAt(state: BoardState, r: number, c: number, color: ColorId): boolean {
  // 预设方块可能在待填位置的任意一侧，须同时检查两端及中间补成的三连。
  const here = { r, c };
  const connects = (from: Pos, to: Pos) => {
    const cell = getCell(state, to.r, to.c);
    return cell && getMatchableColor(cell) === color && !hasWallBetween(state, from, to);
  };

  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const before = { r: r - dr, c: c - dc };
    const after = { r: r + dr, c: c + dc };
    const prev = connects(here, before);
    const next = connects(here, after);
    if (prev && next) return true;
    if (prev && connects(before, { r: r - 2 * dr, c: c - 2 * dc })) return true;
    if (next && connects(after, { r: r + 2 * dr, c: c + 2 * dc })) return true;
  }

  // 待填位置也可能是田字格的任一角。
  for (const dr of [-1, 1]) {
    const vertical = { r: r + dr, c };
    if (!connects(here, vertical)) continue;
    for (const dc of [-1, 1]) {
      const horizontal = { r, c: c + dc };
      const diagonal = { r: r + dr, c: c + dc };
      if (
        connects(here, horizontal) &&
        connects(vertical, diagonal) &&
        connects(horizontal, diagonal)
      ) return true;
    }
  }
  return false;
}

export function fillInitialAnimals(state: BoardState, lockedKeys = new Set<string>()): void {
  const palette = state.level.colors;
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (!cell.active || cell.blocker || cell.piece) continue;
      if (lockedKeys.has(`${r},${c}`)) continue;
      const safe = palette.filter(col => !createsMatchAt(state, r, c, col));
      const color = safe.length > 0 ? pickRandom(state, safe) : pickRandom(state, palette);
      cell.piece = { id: allocId(state), kind: 'animal', color };
    }
  }
}

export function computeInitialGoals(state: BoardState, level: LevelConfig): GoalState[] {
  let activeCount = 0;
  let carpetCount = 0;
  let crateCount = 0;
  let iceCount = 0;
  let cloudCount = 0;
  let honeyCount = 0;
  const dropCounts: Record<string, number> = {};

  for (const row of state.grid) {
    for (const cell of row) {
      if (!cell.active) continue;
      activeCount++;
      if (cell.underlay?.type === 'carpet') carpetCount++;
      if (cell.blocker?.type === 'crate') crateCount++;
      if (cell.blocker?.type === 'cloud') cloudCount++;
      if (cell.blocker?.type === 'honey') honeyCount++;
      if (cell.overlay?.type === 'ice') iceCount++;
      if (cell.piece?.kind === 'drop') {
        dropCounts[cell.piece.dropType] = (dropCounts[cell.piece.dropType] ?? 0) + 1;
      }
    }
  }

  return level.goals.map(g => {
    let target = g.target;
    let current = 0;
    if (g.type === 'carpet') {
      target = target > 0 ? target : activeCount;
      current = carpetCount;
    } else if (g.type === 'crate' && target <= 0) {
      target = crateCount;
    } else if (g.type === 'ice' && target <= 0) {
      target = iceCount;
    } else if (g.type === 'cloud' && target <= 0) {
      target = cloudCount;
    } else if (g.type === 'honey' && target <= 0) {
      target = honeyCount;
    } else if (g.type === 'drop' && target <= 0) {
      target = dropCounts[g.dropType ?? 'milk'] ?? 1;
    }
    return {
      ...g,
      key: goalKeyOf(g),
      target: Math.max(1, target),
      current,
    };
  });
}

export function areGoalsComplete(state: BoardState): boolean {
  return state.goals.every(g => g.current >= g.target);
}
