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

/** 轮廓和格子缓存在静态图层内。 */
export function drawBoardTerrain(
  ctx: CanvasRenderingContext2D,
  state: BoardState,
  loops: Pt[][],
  originX: number,
  originY: number,
  cellSize: number,
): Path2D {
  const terrainPath = buildRoundedTerrainPath(loops, originX, originY, cellSize);

  const width = state.cols * cellSize;
  const height = state.rows * cellSize;
  ctx.save();
  // 侧壁只露在异形托盘之外。三道不同宽度的描边形成胡桃木底座与黄铜包边。
  const scale = ctx.getTransform().a;
  const rim = Math.max(4, Math.min(10, cellSize * .115));
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#160e1bb5';
  ctx.shadowBlur = 12 * scale;
  ctx.shadowOffsetY = 6 * scale;
  ctx.translate(0, rim * .48);
  ctx.strokeStyle = '#39202a';
  ctx.lineWidth = rim * 2.5;
  ctx.stroke(terrainPath);
  ctx.translate(0, -rim * .48);
  ctx.shadowColor = 'transparent';
  const metal = ctx.createLinearGradient(originX, originY, originX + width * .22, originY + height);
  metal.addColorStop(0, '#ffeda6');
  metal.addColorStop(.23, '#c48a3b');
  metal.addColorStop(.52, '#ffdc7d');
  metal.addColorStop(.8, '#ac602b');
  metal.addColorStop(1, '#f6c866');
  ctx.strokeStyle = metal;
  ctx.lineWidth = rim * 2;
  ctx.stroke(terrainPath);
  ctx.strokeStyle = '#673321';
  ctx.lineWidth = rim * 1.38;
  ctx.stroke(terrainPath);
  ctx.strokeStyle = '#ffcf71';
  ctx.lineWidth = rim * .54;
  ctx.stroke(terrainPath);
  ctx.restore();

  ctx.save();
  ctx.clip(terrainPath, 'evenodd');
  ctx.fillStyle = '#29111f';
  ctx.fillRect(originX, originY, width, height);
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (!state.grid[r][c].active) continue;
      const x = originX + c * cellSize, y = originY + r * cellSize;
      const face = ctx.createLinearGradient(x, y, x, y + cellSize);
      const pale = (r + c) % 2;
      face.addColorStop(0, pale ? '#472323' : '#381b29');
      face.addColorStop(.18, pale ? '#643b31' : '#512838');
      face.addColorStop(.91, pale ? '#744837' : '#603041');
      face.addColorStop(1, pale ? '#8a5140' : '#77384a');
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.roundRect(x + .55, y + .55, cellSize - 1.1, cellSize - 1.1, cellSize * .115);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#270e1abb';
  ctx.lineWidth = Math.max(2, cellSize * .07);
  ctx.stroke(terrainPath);
  ctx.restore();
  return terrainPath;
}

// 只取外轮廓直边的中点。凹口和岛屿沿用地形追踪结果，灯泡不会跨过空格。
export function footlights(loops: Pt[][], originX: number, originY: number, size: number): Pt[] {
  const points: Pt[] = [];
  const offset = Math.max(4, Math.min(10, size * .115)) * .51;
  for (const loop of loops) {
    for (const [i, p] of loop.entries()) {
      const q = loop[(i + 1) % loop.length];
      const dx = Math.sign(q.x - p.x), dy = Math.sign(q.y - p.y);
      const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      for (let n = .5; n < length; n++) {
        points.push({
          x: originX + (p.x + n * dx) * size + offset * dy,
          y: originY + (p.y + n * dy) * size - offset * dx,
        });
      }
    }
  }
  return points;
}
