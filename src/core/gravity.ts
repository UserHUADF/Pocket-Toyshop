import {
  AnimalPiece,
  BoardState,
  FallMove,
  GameEvent,
  Piece,
  Pos,
  goalKeyOf,
} from './types';
import {
  allocId,
  canPieceMove,
  createsMatchAt,
  getCell,
  hasWallBetween,
  isFallEmpty,
  nextRandom,
  pickRandom,
} from './board';
import { findBestHint, findMatches } from './matcher';

/** 检查底部出口的掉落收集物，将其收集并移出棋盘 */
export function collectDropsAtExits(state: BoardState): GameEvent[] {
  const events: GameEvent[] = [];
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (!cell.active || !cell.exit || cell.overlay || cell.blocker) continue;
      if (cell.piece?.kind === 'drop') {
        const drop = cell.piece;
        cell.piece = null;
        const gKey = goalKeyOf({ type: 'drop', dropType: drop.dropType });
        const goal = state.goals.find(g => g.key === gKey);
        if (goal) {
          goal.current = Math.min(goal.target, goal.current + 1);
        }
        state.score += 150;
        events.push({
          type: 'drop_collect',
          dropType: drop.dropType,
          from: { r, c },
          pieceId: drop.id,
          goalKey: gKey,
        });
        if (goal) {
          events.push({
            type: 'goal_collect',
            goalKey: gKey,
            from: { r, c },
            amount: 1,
            current: goal.current,
            target: goal.target,
          });
        }
      }
    }
  }
  return events;
}

/** 判断某格正上方是否被固定阻挡（导致必须依赖斜向滑落补充） */
function isBlockedFromDirectlyAbove(state: BoardState, r: number, c: number): boolean {
  const cell = state.grid[r][c];
  if (cell.spawner) return false;
  for (let ur = r - 1; ur >= 0; ur--) {
    const up = state.grid[ur][c];
    if (!up.active) return true;
    if (hasWallBetween(state, { r: ur, c }, { r: ur + 1, c })) return true;
    if (up.blocker || up.overlay) return true;
    if (up.piece && canPieceMove(up)) return false;
    if (up.spawner) return false;
  }
  return true;
}

/**
 * Playrix 标准重力物理：
 * 1) 优先垂直下落与顶部 Spawner 生成；
 * 2) 当垂直无法填充被障碍/冰锁/空洞遮挡的空位时，允许左右斜上方方块斜向滑落（Diagonal Slide）；
 * 3) 记录每个 piece.id 的完整折线轨迹用于 Canvas 丝滑补间动画。
 */
export function resolveGravity(state: BoardState, combo = 1): {
  fallMoves: FallMove[];
  dropEvents: GameEvent[];
} {
  const tracks = new Map<number, FallMove>();
  const dropEvents: GameEvent[] = [];
  const palette = state.level.colors;

  const recordMove = (piece: Piece, from: Pos, to: Pos, spawned: boolean) => {
    const existing = tracks.get(piece.id);
    if (existing) {
      existing.path.push({ ...to });
    } else {
      tracks.set(piece.id, {
        pieceId: piece.id,
        piece,
        path: [{ ...from }, { ...to }],
        spawned,
      });
    }
  };

  let diagonalBias = nextRandom(state) < 0.5 ? -1 : 1;
  let safety = 0;

  while (safety++ < 160) {
    // 每轮先检查是否已有收集物到达出口
    const drops = collectDropsAtExits(state);
    if (drops.length > 0) dropEvents.push(...drops);

    let movedThisPass = false;

    // 阶段 A：垂直下落（自底向上逐格步进）
    for (let c = 0; c < state.cols; c++) {
      for (let r = state.rows - 1; r >= 0; r--) {
        const dest = state.grid[r][c];
        if (!isFallEmpty(dest)) continue;

        // 优先从正上方拉落
        const above = getCell(state, r - 1, c);
        if (
          above &&
          canPieceMove(above) &&
          !hasWallBetween(state, { r: r - 1, c }, { r, c })
        ) {
          const piece = above.piece!;
          above.piece = null;
          dest.piece = piece;
          recordMove(piece, { r: r - 1, c }, { r, c }, false);
          movedThisPass = true;
          continue;
        }

        // 若自身是生成口，且正上方不是有效可落源，生成新方块
        if (dest.spawner) {
          const color = pickRandom(state, palette);
          const piece: Piece = { id: allocId(state), kind: 'animal', color };
          dest.piece = piece;
          recordMove(piece, { r: r - 1, c }, { r, c }, true);
          movedThisPass = true;
        }
      }
    }

    if (movedThisPass) continue;

    // 阶段 B：斜向滑落（绕过障碍/冰锁/空洞）
    let slidThisPass = false;
    diagonalBias = -diagonalBias;
    const dirs = diagonalBias < 0 ? [-1, 1] : [1, -1];

    for (let r = state.rows - 1; r >= 1; r--) {
      for (let c = 0; c < state.cols; c++) {
        const dest = state.grid[r][c];
        if (!isFallEmpty(dest)) continue;
        if (!isBlockedFromDirectlyAbove(state, r, c)) continue;

        for (const dc of dirs) {
          const src = getCell(state, r - 1, c + dc);
          if (!src || !canPieceMove(src)) continue;

          // 检查斜向通道未被两面隔墙同时封死
          const topCell = getCell(state, r - 1, c);
          const sideCell = getCell(state, r, c + dc);
          const routeViaTop =
            topCell &&
            !hasWallBetween(state, { r: r - 1, c: c + dc }, { r: r - 1, c }) &&
            !hasWallBetween(state, { r: r - 1, c }, { r, c });
          const routeViaSide =
            sideCell &&
            !hasWallBetween(state, { r: r - 1, c: c + dc }, { r, c: c + dc }) &&
            !hasWallBetween(state, { r, c: c + dc }, { r, c });
          if (!routeViaTop && !routeViaSide) continue;

          const piece = src.piece!;
          src.piece = null;
          dest.piece = piece;
          recordMove(piece, { r: r - 1, c: c + dc }, { r, c }, false);
          slidThisPass = true;
          break;
        }
      }
    }

    if (!slidThisPass) break;
  }

  // 终态再查一次出口收集
  const finalDrops = collectDropsAtExits(state);
  if (finalDrops.length > 0) dropEvents.push(...finalDrops);

  // 若终态收走了收集物导致底部空出一格，再递归补齐一次
  if (finalDrops.length > 0) {
    const more = resolveGravity(state, combo);
    for (const m of more.fallMoves) {
      const existing = tracks.get(m.pieceId);
      if (existing) {
        existing.path.push(...m.path.slice(1));
      } else {
        tracks.set(m.pieceId, m);
      }
    }
    dropEvents.push(...more.dropEvents);
  }

  // 按最终落点给新木片配色。首波保留部分天降，第二波起尽量让连消来自原有木片。
  for (const move of tracks.values()) {
    if (!move.spawned || move.piece.kind !== 'animal') continue;
    const { r, c } = move.path[move.path.length - 1];
    if (!createsMatchAt(state, r, c, move.piece.color)) continue;
    if (combo === 1 && nextRandom(state) < .06) continue;
    const safe = palette.filter(color => !createsMatchAt(state, r, c, color));
    if (safe.length) move.piece.color = pickRandom(state, safe);
  }

  return {
    fallMoves: [...tracks.values()],
    dropEvents,
  };
}

/** 安全重排场上可移动的普通动物，确保无即时消除且至少存在 1 步可解交换 */
export function shuffleAnimals(
  state: BoardState,
): Array<{ pieceId: number; from: Pos; to: Pos; piece: Piece }> {
  const slots: Array<{ r: number; c: number; piece: AnimalPiece }> = [];
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (canPieceMove(cell) && cell.piece?.kind === 'animal') {
        slots.push({ r, c, piece: cell.piece });
      }
    }
  }
  if (slots.length < 2) return [];

  const origins = new Map(slots.map(({ r, c, piece }) => [piece.id, { r, c }]));
  const pieces = slots.map(s => s.piece);
  // 优先保留全部棋子的颜色。只有死局无法靠换位解开时才允许重新配色。
  const deadlocked = !findBestHint(state);
  const rngState = state.rngState;
  for (let attempt = 0; attempt < (deadlocked ? 50 : 40); attempt++) {
    for (const { r, c } of slots) state.grid[r][c].piece = null;
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(nextRandom(state) * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }

    let filled = 0;
    for (const { r, c } of slots) {
      if (attempt >= 40) {
        // 原色不足三枚时优先凑齐一组。四格直道可排成 A A B A，交换末两格即成三连。
        const safe = state.level.colors.filter(color => !createsMatchAt(state, r, c, color));
        if (!safe.length) break;
        const main = state.level.colors[(attempt - 40) % state.level.colors.length];
        const color = attempt < 45 && safe.includes(main) ? main : pickRandom(state, safe);
        pieces[filled] = { ...pieces[filled], color };
      } else {
        let j = filled;
        while (j < pieces.length && createsMatchAt(state, r, c, pieces[j].color)) j++;
        if (j === pieces.length) break;
        [pieces[filled], pieces[j]] = [pieces[j], pieces[filled]];
      }
      state.grid[r][c].piece = pieces[filled++];
    }

    if (filled !== slots.length || slots.every((s, i) => s.piece.color === pieces[i].color)) continue;
    if (findMatches(state).length || !findBestHint(state)) continue;
    return slots.map(({ r, c }, idx) => ({
      pieceId: pieces[idx].id,
      from: origins.get(pieces[idx].id)!,
      to: { r, c },
      piece: pieces[idx],
    }));
  }

  // 极小或被完全封锁的自定义地图可能无解，保留原局面。
  state.rngState = rngState;
  for (const { r, c, piece } of slots) state.grid[r][c].piece = piece;
  return [];
}
