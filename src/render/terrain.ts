import { BoardState } from '../core/types';

interface Pt {
  x: number;
  y: number;
}

/**
 * 通用有向边界追踪器（升级自原版 terrain()）：
 * 支持任意 rows×cols、U 型凹槽、多内空洞与分离多孤岛，输出全部闭合圆角路径。
 */
export function traceBoardLoops(state: BoardState): Pt[][] {
  const { rows, cols, grid } = state;
  const active = (r: number, c: number) =>
    r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c].active;

  // 为每个有效格提取暴露给空白区的有向边（顺时针外框、逆时针内孔）
  const outEdges = new Map<string, Pt[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = `${x1},${y1}`;
    const list = outEdges.get(k);
    if (list) list.push({ x: x2, y: y2 });
    else outEdges.set(k, [{ x: x2, y: y2 }]);
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!active(r, c)) continue;
      if (!active(r - 1, c)) addEdge(c, r, c + 1, r);         // 上边向右
      if (!active(r, c + 1)) addEdge(c + 1, r, c + 1, r + 1); // 右边向下
      if (!active(r + 1, c)) addEdge(c + 1, r + 1, c, r + 1); // 下边向左
      if (!active(r, c - 1)) addEdge(c, r + 1, c, r);         // 左边向上
    }
  }

  const loops: Pt[][] = [];

  while (outEdges.size > 0) {
    const firstKey = outEdges.keys().next().value as string;
    const [sx, sy] = firstKey.split(',').map(Number);
    const loop: Pt[] = [{ x: sx, y: sy }];
    let cx = sx;
    let cy = sy;
    let prevDx = 0;
    let prevDy = 0;

    while (true) {
      const k = `${cx},${cy}`;
      const list = outEdges.get(k);
      if (!list || list.length === 0) break;

      // 当对角拐点有 2 条出边时，优先选择拐弯方向避免 8 字交叉
      let chosenIdx = 0;
      if (list.length > 1 && (prevDx !== 0 || prevDy !== 0)) {
        const turnIdx = list.findIndex(
          n => n.x - cx !== prevDx || n.y - cy !== prevDy,
        );
        if (turnIdx >= 0) chosenIdx = turnIdx;
      }

      const next = list.splice(chosenIdx, 1)[0];
      if (list.length === 0) outEdges.delete(k);

      prevDx = next.x - cx;
      prevDy = next.y - cy;
      cx = next.x;
      cy = next.y;
      if (cx === sx && cy === sy) break;
      loop.push({ x: cx, y: cy });
    }

    // 合并共线点，只保留真实拐角点以画完美二次圆角
    const corners: Pt[] = [];
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const prev = loop[(i - 1 + n) % n];
      const curr = loop[i];
      const next = loop[(i + 1) % n];
      const dx1 = curr.x - prev.x;
      const dy1 = curr.y - prev.y;
      const dx2 = next.x - curr.x;
      const dy2 = next.y - curr.y;
      if (dx1 * dy2 !== dy1 * dx2) {
        corners.push(curr);
      }
    }
    if (corners.length >= 3) loops.push(corners);
  }

  return loops;
}

/** 将所有闭环绘制成带圆角的 Path2D（含 evenodd 镂空） */
export function buildRoundedTerrainPath(
  loops: Pt[][],
  originX: number,
  originY: number,
  cellSize: number,
  cornerRatio = 0.28,
): Path2D {
  const path = new Path2D();
  const radius = cellSize * cornerRatio;

  for (const pts of loops) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];

      const x = originX + curr.x * cellSize;
      const y = originY + curr.y * cellSize;
      const px = originX + prev.x * cellSize;
      const py = originY + prev.y * cellSize;
      const nx = originX + next.x * cellSize;
      const ny = originY + next.y * cellSize;

      const d1 = Math.hypot(px - x, py - y);
      const d2 = Math.hypot(nx - x, ny - y);
      const r1 = Math.min(radius, d1 * 0.45);
      const r2 = Math.min(radius, d2 * 0.45);

      const sx = x + ((px - x) / d1) * r1;
      const sy = y + ((py - y) / d1) * r1;
      const ex = x + ((nx - x) / d2) * r2;
      const ey = y + ((ny - y) / d2) * r2;

      if (i === 0) path.moveTo(sx, sy);
      else path.lineTo(sx, sy);
      path.quadraticCurveTo(x, y, ex, ey);
    }
    path.closePath();
  }
  return path;
}

/** 轮廓、格子与隔墙缓存在静态图层内。 */
export function drawBoardTerrain(
  ctx: CanvasRenderingContext2D,
  state: BoardState,
  loops: Pt[][],
  originX: number,
  originY: number,
  cellSize: number,
): void {
  const terrainPath = buildRoundedTerrainPath(loops, originX, originY, cellSize);

  const width = state.cols * cellSize;
  const height = state.rows * cellSize;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#162f4159';
  ctx.shadowBlur = cellSize * 0.14;
  ctx.shadowOffsetY = cellSize * 0.07;
  ctx.strokeStyle = '#e3e7e7';
  ctx.lineWidth = Math.max(4, cellSize * 0.1);
  ctx.stroke(terrainPath);
  ctx.shadowColor = 'transparent';

  // 只在可落子的轮廓内铺底，缺口透出场景。
  ctx.clip(terrainPath, 'evenodd');
  const base = ctx.createLinearGradient(originX, originY, originX, originY + height);
  base.addColorStop(0, '#93a9c3f2');
  base.addColorStop(1, '#788eacf2');
  ctx.fillStyle = base;
  ctx.fillRect(originX, originY, width, height);
  ctx.fillStyle = '#e1eef936';
  for (let r = 0; r < state.rows; r++) {
    for (let c = r % 2; c < state.cols; c += 2) {
      ctx.fillRect(originX + c * cellSize, originY + r * cellSize, cellSize, cellSize);
    }
  }
  ctx.strokeStyle = '#32476980';
  ctx.lineWidth = Math.max(2, cellSize * 0.048);
  ctx.stroke(terrainPath);
  ctx.restore();

  // 格间的木栅栏与蓝灰色外框区分
  ctx.save();
  ctx.lineCap = 'round';
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const cell = state.grid[r][c];
      if (!cell.active) continue;
      const x = originX + c * cellSize;
      const y = originY + r * cellSize;
      const drawFence = (x1: number, y1: number, x2: number, y2: number) => {
        ctx.strokeStyle = '#713e23';
        ctx.lineWidth = Math.max(6, cellSize * 0.12);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = '#efb16a';
        ctx.lineWidth = Math.max(3, cellSize * 0.055);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      };
      if (cell.walls.right) drawFence(x + cellSize, y + 4, x + cellSize, y + cellSize - 4);
      if (cell.walls.bottom) drawFence(x + 4, y + cellSize, x + cellSize - 4, y + cellSize);
      if (cell.walls.left && c === 0) drawFence(x, y + 4, x, y + cellSize - 4);
      if (cell.walls.top && r === 0) drawFence(x + 4, y, x + cellSize - 4, y);
    }
  }
  ctx.restore();
}

export function drawDropArrows(
  ctx: CanvasRenderingContext2D,
  state: BoardState,
  originX: number,
  originY: number,
  cellSize: number,
  timeSec: number,
): void {
  const hasDropGoal = state.goals.some(g => g.type === 'drop');
  if (hasDropGoal) {
    const bounce = Math.sin(timeSec * 5) * cellSize * 0.06;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (!cell.active || !cell.exit) continue;
        const cx = originX + (c + 0.5) * cellSize;
        const cy = originY + (r + 1) * cellSize + cellSize * 0.16 + bounce;
        const w = cellSize * 0.22;
        const h = cellSize * 0.18;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - w, cy - h * 0.5);
        ctx.lineTo(cx + w, cy - h * 0.5);
        ctx.lineTo(cx, cy + h * 0.75);
        ctx.closePath();
        const gold = ctx.createLinearGradient(0, cy - h * .5, 0, cy + h * .75);
        gold.addColorStop(0, '#fff4bc');
        gold.addColorStop(1, '#ffb433');
        ctx.lineJoin = 'round';
        ctx.fillStyle = gold;
        ctx.fill();
        ctx.strokeStyle = '#734722';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
