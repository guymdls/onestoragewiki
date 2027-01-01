import type {
  MatrixCellModel,
  MatrixColKey,
  MatrixColumnMeta,
  MatrixConnection,
  MatrixNodeItem,
  MatrixRowKey,
  MatrixRowMeta,
  StackMatrixModel,
} from '../lib/matrixModel';
import {
  buildRoundedPipelinePath,
  type PipelineLayoutBounds,
  type PipelinePoint,
  type PipelineRect,
} from './stackPipelineLayout';

export interface MatrixSubGroupHeaderLayout {
  label: string;
  rect: PipelineRect;
}

export interface MatrixNodeLayout {
  id: string;
  cellId: string;
  item: MatrixNodeItem;
  rect: PipelineRect;
  center: PipelinePoint;
  leftAnchor: PipelinePoint;
  rightAnchor: PipelinePoint;
  topAnchor: PipelinePoint;
  bottomAnchor: PipelinePoint;
}

export interface MatrixCellLayout {
  id: string;
  cell: MatrixCellModel;
  rect: PipelineRect;
  headerRect: PipelineRect;
  footerRect: PipelineRect | null;
  nandRect: PipelineRect | null;
  subGroupHeaders: MatrixSubGroupHeaderLayout[];
  nodes: MatrixNodeLayout[];
  columnCount: 1 | 2;
}

export interface MatrixColumnHeaderLayout {
  meta: MatrixColumnMeta;
  rect: PipelineRect;
  backdropRect: PipelineRect;
}

export interface MatrixRowHeaderLayout {
  meta: MatrixRowMeta;
  rect: PipelineRect;
}

export interface MatrixEdgeLayout {
  id: string;
  connection: MatrixConnection;
  points: PipelinePoint[];
  svgPath: string;
  labelPoint: PipelinePoint;
  labelRect: PipelineRect;
  arrowTip: PipelinePoint;
  arrowAngleDeg: number;
}

export interface StackMatrixLayoutResult {
  orientation: 'horizontal' | 'vertical';
  columnHeaders: MatrixColumnHeaderLayout[];
  rowHeaders: MatrixRowHeaderLayout[];
  cells: MatrixCellLayout[];
  cellsById: Record<string, MatrixCellLayout>;
  nodesById: Record<string, MatrixNodeLayout>;
  edges: MatrixEdgeLayout[];
  oobDividerRect: PipelineRect | null;
  oobCollapsed: boolean;
  bounds: PipelineLayoutBounds;
}

export interface ComputeStackMatrixLayoutOptions {
  orientation?: 'horizontal' | 'vertical';
  compactWidth?: number;
  nandFolded?: boolean;
  oobCollapsed?: boolean;
}

const LEFT_ROW_PILL_W = 84;
const ROW_PILL_TO_GRID_GAP = 14;
const COL_CORRIDOR_X = 98;
const ROW_GUTTER_Y = 44;
const COL_HEADER_H = 42;
const HEADER_TO_ROW0_GAP = 10;

const CELL_PAD_X = 10;
const CELL_PAD_BOTTOM = 10;
const CELL_HEADER_H = 32;
const SUBGROUP_H = 18;
const CARD_GAP_Y = 6;
const CARD_GAP_X = 8;
const CELL_FOOTER_H = 26;
const MATRIX_MARGIN = 18;

const BASE_COL_WIDTHS: Record<MatrixColKey, number> = {
  hostCol: 316,
  fabricCol: 274,
  deviceCol: 320,
  mediaCol: 348,
};

const EXPANDED_COL_WIDTHS: Record<MatrixColKey, number> = {
  hostCol: 476,
  fabricCol: 420,
  deviceCol: 476,
  mediaCol: 452,
};

function estimateNodeHeight(item: MatrixNodeItem, width: number, isCompactOob: boolean): number {
  if (isCompactOob) {
    return 40;
  }
  const innerW = Math.max(150, width - 20);
  const titleLines = item.title.length > innerW / 6.6 ? 2 : 1;
  const hasStripes = item.memoryStripes.length > 0;
  const hasMetrics = item.headlineMetrics.length > 0;
  const hasRunsOn = Boolean(item.runsOnLabel);
  return (
    20 +
    titleLines * 15 +
    (hasStripes ? 21 : 14) +
    (hasMetrics || hasRunsOn ? 19 : 0) +
    6
  );
}

function makeMatrixNodeLayout(
  item: MatrixNodeItem,
  rect: PipelineRect,
): MatrixNodeLayout {
  const cx = rect.x + rect.width * 0.5;
  const cy = rect.y + rect.height * 0.5;
  return {
    id: item.id,
    cellId: item.cellId,
    item,
    rect,
    center: { x: cx, y: cy },
    leftAnchor: { x: rect.x, y: cy },
    rightAnchor: { x: rect.x + rect.width, y: cy },
    topAnchor: { x: cx, y: rect.y },
    bottomAnchor: { x: cx, y: rect.y + rect.height },
  };
}

interface MeasuredCellContent {
  cell: MatrixCellModel;
  columnCount: 1 | 2;
  naturalHeight: number;
  nandHeight: number;
}

function measureCellNaturalHeight(
  cell: MatrixCellModel,
  colWidth: number,
  nandFolded: boolean,
  isCompactOob: boolean,
): MeasuredCellContent {
  const useTwoCols =
    (cell.isExpanded && cell.visibleNodes.length > 3) ||
    (isCompactOob && colWidth >= 300 && cell.visibleNodes.length >= 2);
  const columnCount: 1 | 2 = useTwoCols ? 2 : 1;
  const areaW = colWidth - CELL_PAD_X * 2;
  const cardW = columnCount === 2 ? (areaW - CARD_GAP_X) * 0.5 : areaW;

  let y = CELL_HEADER_H + 6;

  if (cell.hasNandCutaway) {
    const nandH = nandFolded ? 186 : Math.round(areaW * (420 / 640)) + 36;
    const hasFooter = cell.hiddenNodeCount > 0 || cell.isExpanded;
    const extraNodesH =
      cell.visibleNodes.length > 0
        ? cell.visibleNodes.length * 56 + 8
        : 0;
    const total =
      y +
      nandH +
      extraNodesH +
      (hasFooter ? CELL_FOOTER_H + 6 : 0) +
      CELL_PAD_BOTTOM;
    return {
      cell,
      columnCount: 1,
      naturalHeight: total,
      nandHeight: nandH,
    };
  }

  // Group runs by subGroupLabel
  const groups: Array<{ label: string; items: MatrixNodeItem[] }> = [];
  for (const item of cell.visibleNodes) {
    const gLabel = cell.isExpanded && !isCompactOob ? item.subGroupLabel : '';
    const last = groups[groups.length - 1];
    if (!last || last.label !== gLabel) {
      groups.push({ label: gLabel, items: [item] });
    } else {
      last.items.push(item);
    }
  }

  for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
    const grp = groups[gIdx]!;
    if (grp.label && (groups.length > 1 || cell.isExpanded)) {
      if (gIdx > 0) y += 4;
      y += SUBGROUP_H + 4;
    }
    const step = columnCount;
    for (let i = 0; i < grp.items.length; i += step) {
      const a = grp.items[i]!;
      const b = columnCount === 2 ? (grp.items[i + 1] ?? null) : null;
      const hA = estimateNodeHeight(a, cardW, isCompactOob);
      const hB = b ? estimateNodeHeight(b, cardW, isCompactOob) : 0;
      y += Math.max(hA, hB);
      if (i + step < grp.items.length || gIdx < groups.length - 1) {
        y += CARD_GAP_Y;
      }
    }
  }

  if (cell.hiddenNodeCount > 0 || cell.isExpanded) {
    y += 8 + CELL_FOOTER_H;
  }

  return {
    cell,
    columnCount,
    naturalHeight: Math.max(isCompactOob ? 96 : 148, y + CELL_PAD_BOTTOM),
    nandHeight: 0,
  };
}

function placeCellContents(
  measured: MeasuredCellContent,
  x: number,
  y: number,
  width: number,
  alignedHeight: number,
  isCompactOob: boolean,
): MatrixCellLayout {
  const { cell, columnCount, nandHeight } = measured;
  const headerRect: PipelineRect = {
    x,
    y,
    width,
    height: CELL_HEADER_H,
  };

  const cardX = x + CELL_PAD_X;
  const areaW = width - CELL_PAD_X * 2;
  const cardW = columnCount === 2 ? (areaW - CARD_GAP_X) * 0.5 : areaW;
  let curY = y + CELL_HEADER_H + 6;

  const subGroupHeaders: MatrixSubGroupHeaderLayout[] = [];
  const nodes: MatrixNodeLayout[] = [];
  let nandRect: PipelineRect | null = null;

  if (cell.hasNandCutaway && nandHeight > 0) {
    nandRect = {
      x: cardX,
      y: curY,
      width: areaW,
      height: nandHeight,
    };
    curY += nandHeight + 6;
  }

  const groups: Array<{ label: string; items: MatrixNodeItem[] }> = [];
  for (const item of cell.visibleNodes) {
    const gLabel = cell.isExpanded && !isCompactOob ? item.subGroupLabel : '';
    const last = groups[groups.length - 1];
    if (!last || last.label !== gLabel) {
      groups.push({ label: gLabel, items: [item] });
    } else {
      last.items.push(item);
    }
  }

  for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
    const grp = groups[gIdx]!;
    if (grp.label && (groups.length > 1 || cell.isExpanded)) {
      if (gIdx > 0) curY += 4;
      subGroupHeaders.push({
        label: grp.label,
        rect: {
          x: cardX,
          y: curY,
          width: areaW,
          height: SUBGROUP_H,
        },
      });
      curY += SUBGROUP_H + 4;
    }

    const step = columnCount;
    for (let i = 0; i < grp.items.length; i += step) {
      const a = grp.items[i]!;
      const b = columnCount === 2 ? (grp.items[i + 1] ?? null) : null;
      const hA = estimateNodeHeight(a, cardW, isCompactOob);
      const hB = b ? estimateNodeHeight(b, cardW, isCompactOob) : 0;
      const rowH = Math.max(hA, hB);

      nodes.push(
        makeMatrixNodeLayout(a, {
          x: cardX,
          y: curY,
          width: cardW,
          height: rowH,
        }),
      );
      if (b) {
        nodes.push(
          makeMatrixNodeLayout(b, {
            x: cardX + cardW + CARD_GAP_X,
            y: curY,
            width: cardW,
            height: rowH,
          }),
        );
      }

      curY += rowH;
      if (i + step < grp.items.length || gIdx < groups.length - 1) {
        curY += CARD_GAP_Y;
      }
    }
  }

  let footerRect: PipelineRect | null = null;
  if (cell.hiddenNodeCount > 0 || cell.isExpanded) {
    const footerY = Math.max(
      curY + 6,
      y + alignedHeight - CELL_PAD_BOTTOM - CELL_FOOTER_H,
    );
    footerRect = {
      x: cardX,
      y: footerY,
      width: areaW,
      height: CELL_FOOTER_H,
    };
  }

  return {
    id: cell.id,
    cell,
    rect: { x, y, width, height: alignedHeight },
    headerRect,
    footerRect,
    nandRect,
    subGroupHeaders,
    nodes,
    columnCount,
  };
}

function rectsOverlap(a: PipelineRect, b: PipelineRect, pad = 3): boolean {
  return (
    a.x - pad < b.x + b.width &&
    a.x + a.width + pad > b.x &&
    a.y - pad < b.y + b.height &&
    a.y + a.height + pad > b.y
  );
}

function computeArrowAngle(points: PipelinePoint[]): {
  tip: PipelinePoint;
  angleDeg: number;
} {
  if (points.length === 0) return { tip: { x: 0, y: 0 }, angleDeg: 0 };
  const tip = points[points.length - 1]!;
  for (let i = points.length - 2; i >= 0; i -= 1) {
    const prev = points[i]!;
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    if (Math.hypot(dx, dy) > 0.5) {
      return {
        tip,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      };
    }
  }
  return { tip, angleDeg: 0 };
}

function routeDesktopEdges(
  model: StackMatrixModel,
  cellsById: Record<string, MatrixCellLayout>,
  nodesById: Record<string, MatrixNodeLayout>,
  corridorCenterX: number[],
  gutterCenterY: number[],
): MatrixEdgeLayout[] {
  const edges: MatrixEdgeLayout[] = [];
  const placedLabels: PipelineRect[] = [];

  // Track slight offsets in corridors/gutters so multiple active trace lines never sit on top of each other
  const gutterUsage = new Map<string, number>();
  const nextTrackOffset = (slot: string): number => {
    const idx = gutterUsage.get(slot) ?? 0;
    gutterUsage.set(slot, idx + 1);
    if (idx === 0) return 0;
    const sign = idx % 2 === 1 ? 1 : -1;
    return sign * Math.ceil(idx / 2) * 7;
  };

  const sortedConns = [...model.connections].sort((a, b) => {
    if (a.isPrimaryTrunk !== b.isPrimaryTrunk) return a.isPrimaryTrunk ? -1 : 1;
    if (a.isFlowActive !== b.isFlowActive) return a.isFlowActive ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  for (const conn of sortedConns) {
    const fromCell = cellsById[conn.fromCellId];
    const toCell = cellsById[conn.toCellId];
    if (!fromCell || !toCell) continue;

    const fromNode =
      !conn.isPrimaryTrunk && conn.fromNodeId ? nodesById[conn.fromNodeId] : null;
    const toNode =
      !conn.isPrimaryTrunk && conn.toNodeId ? nodesById[conn.toNodeId] : null;

    let points: PipelinePoint[];
    const sameRow = conn.fromRowIndex === conn.toRowIndex;
    const sameCol = conn.fromColIndex === conn.toColIndex;
    const adjCol = Math.abs(conn.toColIndex - conn.fromColIndex) === 1;
    const adjRow = Math.abs(conn.toRowIndex - conn.fromRowIndex) === 1;

    if (sameRow && sameCol && fromNode && toNode) {
      // Intra-cell trace: pop 16px out into the open right corridor and back into target card (never crossing over sibling cards!)
      const jogX =
        fromCell.rect.x +
        fromCell.rect.width +
        16 +
        Math.abs(nextTrackOffset(`intra:${fromCell.id}`));
      points = [
        fromNode.rightAnchor,
        { x: jogX, y: fromNode.rightAnchor.y },
        { x: jogX, y: toNode.rightAnchor.y },
        toNode.rightAnchor,
      ];
    } else if (conn.isPrimaryTrunk && sameRow && adjCol) {
      // Dead-straight horizontal corridor highway!
      const goingRight = conn.toColIndex > conn.fromColIndex;
      const yMid = fromCell.rect.y + fromCell.rect.height * 0.52;
      const startX = goingRight
        ? fromCell.rect.x + fromCell.rect.width
        : fromCell.rect.x;
      const endX = goingRight
        ? toCell.rect.x
        : toCell.rect.x + toCell.rect.width;
      points = [
        { x: startX, y: yMid },
        { x: endX, y: yMid },
      ];
    } else if (conn.isPrimaryTrunk && sameCol && adjRow) {
      // Dead-straight vertical stack-to-silicon connector!
      const goingDown = conn.toRowIndex > conn.fromRowIndex;
      const xMid = fromCell.rect.x + fromCell.rect.width * 0.5;
      const startY = goingDown
        ? fromCell.rect.y + fromCell.rect.height
        : fromCell.rect.y;
      const endY = goingDown
        ? toCell.rect.y
        : toCell.rect.y + toCell.rect.height;
      points = [
        { x: xMid, y: startY },
        { x: xMid, y: endY },
      ];
    } else if (sameRow && adjCol) {
      // Node-level or secondary adjacent-column trace via vertical corridor center
      const goingRight = conn.toColIndex > conn.fromColIndex;
      const corrIdx = Math.min(conn.fromColIndex, conn.toColIndex);
      const midX =
        (corridorCenterX[corrIdx] ?? (fromCell.rect.x + toCell.rect.x) * 0.5) +
        nextTrackOffset(`corr:${corrIdx}`);
      const startPt = fromNode
        ? goingRight
          ? fromNode.rightAnchor
          : fromNode.leftAnchor
        : {
            x: goingRight ? fromCell.rect.x + fromCell.rect.width : fromCell.rect.x,
            y: fromCell.rect.y + fromCell.rect.height * 0.5,
          };
      const endPt = toNode
        ? goingRight
          ? toNode.leftAnchor
          : toNode.rightAnchor
        : {
            x: goingRight ? toCell.rect.x : toCell.rect.x + toCell.rect.width,
            y: toCell.rect.y + toCell.rect.height * 0.5,
          };
      points = [
        startPt,
        { x: midX, y: startPt.y },
        { x: midX, y: endPt.y },
        endPt,
      ];
    } else if (sameCol && adjRow) {
      // Node-level vertical trace via horizontal row gutter
      const goingDown = conn.toRowIndex > conn.fromRowIndex;
      const gutIdx = Math.min(conn.fromRowIndex, conn.toRowIndex);
      const midY =
        (gutterCenterY[gutIdx] ?? (fromCell.rect.y + toCell.rect.y) * 0.5) +
        nextTrackOffset(`gut:${gutIdx}`);
      const startPt = fromNode
        ? goingDown
          ? fromNode.bottomAnchor
          : fromNode.topAnchor
        : {
            x: fromCell.rect.x + fromCell.rect.width * 0.5,
            y: goingDown ? fromCell.rect.y + fromCell.rect.height : fromCell.rect.y,
          };
      const endPt = toNode
        ? goingDown
          ? toNode.topAnchor
          : toNode.bottomAnchor
        : {
            x: toCell.rect.x + toCell.rect.width * 0.5,
            y: goingDown ? toCell.rect.y : toCell.rect.y + toCell.rect.height,
          };
      points = [
        startPt,
        { x: startPt.x, y: midY },
        { x: endPt.x, y: midY },
        endPt,
      ];
    } else {
      // Multi-column or cross-row trace: exit into nearest vertical corridor -> travel along horizontal row gutter -> enter target corridor -> target!
      const goingRight = conn.toColIndex >= conn.fromColIndex;
      const exitCorrIdx = Math.max(
        0,
        Math.min(
          corridorCenterX.length - 1,
          goingRight ? conn.fromColIndex : conn.fromColIndex - 1,
        ),
      );
      const entryCorrIdx = Math.max(
        0,
        Math.min(
          corridorCenterX.length - 1,
          goingRight ? Math.max(0, conn.toColIndex - 1) : conn.toColIndex,
        ),
      );
      const gutIdx =
        conn.fromRowIndex === 2 || conn.toRowIndex === 2 ? 1 : 0;
      const corrX1 =
        (corridorCenterX[exitCorrIdx] ?? fromCell.rect.x + fromCell.rect.width + 24) +
        nextTrackOffset(`corr:${exitCorrIdx}`);
      const corrX2 =
        (corridorCenterX[entryCorrIdx] ?? toCell.rect.x - 24) +
        nextTrackOffset(`corr:${entryCorrIdx}`);
      const gutY =
        (gutterCenterY[gutIdx] ?? fromCell.rect.y + fromCell.rect.height + 22) +
        nextTrackOffset(`gut:${gutIdx}`);

      const startPt = fromNode
        ? goingRight
          ? fromNode.rightAnchor
          : fromNode.leftAnchor
        : {
            x: goingRight ? fromCell.rect.x + fromCell.rect.width : fromCell.rect.x,
            y: fromCell.rect.y + fromCell.rect.height * 0.5,
          };
      const endPt = toNode
        ? goingRight
          ? toNode.leftAnchor
          : toNode.rightAnchor
        : {
            x: goingRight ? toCell.rect.x : toCell.rect.x + toCell.rect.width,
            y: toCell.rect.y + toCell.rect.height * 0.5,
          };

      points = [
        startPt,
        { x: corrX1, y: startPt.y },
        { x: corrX1, y: gutY },
        { x: corrX2, y: gutY },
        { x: corrX2, y: endPt.y },
        endPt,
      ];
    }

    const svgPath = buildRoundedPipelinePath(points, 8);
    const { tip, angleDeg } = computeArrowAngle(points);

    // Midpoint label anchor: strongly prefer horizontal corridor/gutter segments so pills stay in open gutters
    let bestMid: PipelinePoint = {
      x: (points[0]!.x + points[points.length - 1]!.x) * 0.5,
      y: (points[0]!.y + points[points.length - 1]!.y) * 0.5,
    };
    let bestScore = -1;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const isHoriz = Math.abs(b.y - a.y) < 1.5 && len >= 36;
      const score = len + (isHoriz ? 400 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestMid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
      }
    }

    const cellHeaderBoxes = Object.values(cellsById).map((cl) => cl.headerRect);
    const labelW = Math.max(58, Math.min(168, conn.label.length * 6.1 + 16));
    const labelH = 19;
    // Keep intra-cell trace labels cleanly outside the source card's right edge inside the vertical corridor
    if (sameRow && sameCol && fromNode && toNode) {
      bestMid = {
        x: Math.min(
          fromCell.rect.x + fromCell.rect.width + labelW * 0.5 + 22,
          (corridorCenterX[conn.fromColIndex] ?? fromCell.rect.x + fromCell.rect.width + 64),
        ),
        y: (fromNode.rightAnchor.y + toNode.rightAnchor.y) * 0.5,
      };
    }
    let chosenCenter = bestMid;
    let chosenRect: PipelineRect = {
      x: bestMid.x - labelW * 0.5,
      y: bestMid.y - labelH * 0.5,
      width: labelW,
      height: labelH,
    };

    const candidateOffsets: Array<[number, number]> = [
      [0, 0],
      [0, -13],
      [0, 13],
      [0, -25],
      [0, 25],
      [38, 0],
      [-38, 0],
    ];
    for (const [dx, dy] of candidateOffsets) {
      const cx = bestMid.x + dx;
      const cy = bestMid.y + dy;
      const cand: PipelineRect = {
        x: cx - labelW * 0.5,
        y: cy - labelH * 0.5,
        width: labelW,
        height: labelH,
      };
      if (
        !placedLabels.some((r) => rectsOverlap(cand, r, 3)) &&
        !cellHeaderBoxes.some((r) => rectsOverlap(cand, r, 2))
      ) {
        chosenCenter = { x: cx, y: cy };
        chosenRect = cand;
        break;
      }
    }
    placedLabels.push(chosenRect);

    edges.push({
      id: conn.id,
      connection: conn,
      points,
      svgPath,
      labelPoint: chosenCenter,
      labelRect: chosenRect,
      arrowTip: tip,
      arrowAngleDeg: angleDeg,
    });
  }

  return edges;
}

export function computeStackMatrixLayout(
  model: StackMatrixModel,
  options?: ComputeStackMatrixLayoutOptions,
): StackMatrixLayoutResult {
  const orientation = options?.orientation ?? 'horizontal';
  const nandFolded = options?.nandFolded ?? false;
  const oobCollapsed = options?.oobCollapsed ?? false;

  if (orientation === 'vertical') {
    const colW = Math.max(240, Math.min(358, options?.compactWidth ?? 348));
    let curY = MATRIX_MARGIN;
    const x = MATRIX_MARGIN;
    const columnHeaders: MatrixColumnHeaderLayout[] = [];
    const cells: MatrixCellLayout[] = [];
    const cellsById: Record<string, MatrixCellLayout> = {};
    const nodesById: Record<string, MatrixNodeLayout> = {};

    for (const colMeta of model.columns) {
      const colStartY = curY;
      const hdrRect: PipelineRect = { x, y: curY, width: colW, height: COL_HEADER_H };
      curY += COL_HEADER_H + 8;

      const rowKeysToRender: MatrixRowKey[] = oobCollapsed
        ? ['stackRow', 'siliconRow']
        : ['stackRow', 'siliconRow', 'oobRow'];

      for (const rKey of rowKeysToRender) {
        const cellModel = model.cells.find(
          (c) => c.colKey === colMeta.key && c.rowKey === rKey,
        );
        if (!cellModel) continue;
        if (
          rKey === 'oobRow' &&
          cellModel.visibleNodes.length === 0 &&
          !cellModel.hasNandCutaway
        ) {
          continue;
        }
        const measured = measureCellNaturalHeight(
          cellModel,
          colW,
          nandFolded,
          rKey === 'oobRow' && !cellModel.isExpanded,
        );
        const placed = placeCellContents(
          measured,
          x,
          curY,
          colW,
          measured.naturalHeight,
          rKey === 'oobRow' && !cellModel.isExpanded,
        );
        cells.push(placed);
        cellsById[placed.id] = placed;
        for (const nl of placed.nodes) nodesById[nl.id] = nl;
        curY += placed.rect.height + 12;
      }

      columnHeaders.push({
        meta: colMeta,
        rect: hdrRect,
        backdropRect: {
          x,
          y: colStartY,
          width: colW,
          height: Math.max(COL_HEADER_H, curY - colStartY - 4),
        },
      });
      curY += 14;
    }

    return {
      orientation: 'vertical',
      columnHeaders,
      rowHeaders: [],
      cells,
      cellsById,
      nodesById,
      edges: [],
      oobDividerRect: {
        x,
        y: curY,
        width: colW,
        height: 30,
      },
      oobCollapsed,
      bounds: {
        minX: 0,
        minY: 0,
        maxX: x + colW + MATRIX_MARGIN,
        maxY: curY + 30 + MATRIX_MARGIN,
        width: x + colW + MATRIX_MARGIN * 2,
        height: curY + 30 + MATRIX_MARGIN * 2,
      },
    };
  }

  // Desktop Horizontal 4-Column × 3-Row Aligned Swimlane Matrix
  const colWidths: number[] = [];
  const colX: number[] = [];
  let cursorX = MATRIX_MARGIN + LEFT_ROW_PILL_W + ROW_PILL_TO_GRID_GAP;

  for (let cIdx = 0; cIdx < model.columns.length; cIdx += 1) {
    const colMeta = model.columns[cIdx]!;
    const anyCellExpanded = model.cells.some(
      (c) => c.colKey === colMeta.key && c.isExpanded,
    );
    const w = anyCellExpanded
      ? EXPANDED_COL_WIDTHS[colMeta.key]
      : BASE_COL_WIDTHS[colMeta.key];
    colWidths.push(w);
    colX.push(cursorX);
    cursorX += w + (cIdx < model.columns.length - 1 ? COL_CORRIDOR_X : 0);
  }

  const corridorCenterX: number[] = [];
  for (let cIdx = 0; cIdx < model.columns.length - 1; cIdx += 1) {
    corridorCenterX.push(colX[cIdx]! + colWidths[cIdx]! + COL_CORRIDOR_X * 0.5);
  }

  // Measure natural height of every cell so each Row aligns across all 4 columns!
  const measuredByCellId = new Map<string, MeasuredCellContent>();
  const rowHeights: number[] = [0, 0, 0];

  for (let rIdx = 0; rIdx < model.rows.length; rIdx += 1) {
    const rowMeta = model.rows[rIdx]!;
    if (rIdx === 2 && oobCollapsed) {
      rowHeights[2] = 0;
      continue;
    }
    let maxH = rIdx === 2 ? 104 : 168;
    for (let cIdx = 0; cIdx < model.columns.length; cIdx += 1) {
      const colMeta = model.columns[cIdx]!;
      const cell = model.cells.find(
        (c) => c.rowKey === rowMeta.key && c.colKey === colMeta.key,
      )!;
      // If mediaCol in oobRow has 0 items, deviceCol spans across Col 2 + Col 3!
      if (
        rIdx === 2 &&
        cIdx === 3 &&
        cell.allNodes.length === 0 &&
        !cell.hasNandCutaway
      ) {
        continue;
      }
      const mediaOobCell =
        rIdx === 2
          ? model.cells.find((c) => c.rowKey === 'oobRow' && c.colKey === 'mediaCol')
          : null;
      const effectiveW =
        rIdx === 2 &&
        cIdx === 2 &&
        mediaOobCell &&
        mediaOobCell.allNodes.length === 0
          ? colWidths[2]! + COL_CORRIDOR_X + colWidths[3]!
          : colWidths[cIdx]!;

      const isCompactOob = rIdx === 2 && !cell.isExpanded;
      const m = measureCellNaturalHeight(cell, effectiveW, nandFolded, isCompactOob);
      measuredByCellId.set(cell.id, m);
      if (m.naturalHeight > maxH) maxH = m.naturalHeight;
    }
    rowHeights[rIdx] = maxH;
  }

  const headerY = MATRIX_MARGIN;
  const row0Y = headerY + COL_HEADER_H + HEADER_TO_ROW0_GAP;
  const gutter0CenterY = row0Y + rowHeights[0]! + ROW_GUTTER_Y * 0.5;
  const row1Y = row0Y + rowHeights[0]! + ROW_GUTTER_Y;
  const gutter1CenterY = row1Y + rowHeights[1]! + ROW_GUTTER_Y * 0.5;
  const oobDividerY = row1Y + rowHeights[1]! + 10;
  const row2Y = row1Y + rowHeights[1]! + ROW_GUTTER_Y;

  const rowY = [row0Y, row1Y, row2Y];
  const gutterCenterY = [gutter0CenterY, gutter1CenterY];

  const cells: MatrixCellLayout[] = [];
  const cellsById: Record<string, MatrixCellLayout> = {};
  const nodesById: Record<string, MatrixNodeLayout> = {};

  const mediaOobCell = model.cells.find(
    (c) => c.rowKey === 'oobRow' && c.colKey === 'mediaCol',
  );
  const deviceSpansOob = Boolean(mediaOobCell && mediaOobCell.allNodes.length === 0);

  for (let rIdx = 0; rIdx < model.rows.length; rIdx += 1) {
    if (rIdx === 2 && oobCollapsed) continue;
    const rowMeta = model.rows[rIdx]!;
    for (let cIdx = 0; cIdx < model.columns.length; cIdx += 1) {
      if (rIdx === 2 && cIdx === 3 && deviceSpansOob) continue;
      const colMeta = model.columns[cIdx]!;
      const cell = model.cells.find(
        (c) => c.rowKey === rowMeta.key && c.colKey === colMeta.key,
      )!;
      const m = measuredByCellId.get(cell.id);
      if (!m) continue;
      const w =
        rIdx === 2 && cIdx === 2 && deviceSpansOob
          ? colWidths[2]! + COL_CORRIDOR_X + colWidths[3]!
          : colWidths[cIdx]!;
      const placed = placeCellContents(
        m,
        colX[cIdx]!,
        rowY[rIdx]!,
        w,
        rowHeights[rIdx]!,
        rIdx === 2 && !cell.isExpanded,
      );
      cells.push(placed);
      cellsById[placed.id] = placed;
      for (const nl of placed.nodes) nodesById[nl.id] = nl;
    }
  }

  const totalGridRight =
    colX[colX.length - 1]! + colWidths[colWidths.length - 1]!;
  const bottomBeforeMargin = oobCollapsed
    ? oobDividerY + 28
    : row2Y + rowHeights[2]!;

  const columnHeaders: MatrixColumnHeaderLayout[] = model.columns.map(
    (meta, cIdx) => ({
      meta,
      rect: {
        x: colX[cIdx]!,
        y: headerY,
        width: colWidths[cIdx]!,
        height: COL_HEADER_H,
      },
      backdropRect: {
        x: colX[cIdx]! - 4,
        y: headerY,
        width: colWidths[cIdx]! + 8,
        height: row1Y + rowHeights[1]! - headerY + 4,
      },
    }),
  );

  const rowHeaders: MatrixRowHeaderLayout[] = [];
  for (let rIdx = 0; rIdx < model.rows.length; rIdx += 1) {
    if (rIdx === 2 && oobCollapsed) continue;
    rowHeaders.push({
      meta: model.rows[rIdx]!,
      rect: {
        x: MATRIX_MARGIN,
        y: rowY[rIdx]!,
        width: LEFT_ROW_PILL_W,
        height: rowHeights[rIdx]!,
      },
    });
  }

  const oobDividerRect: PipelineRect = {
    x: colX[0]!,
    y: oobDividerY,
    width: totalGridRight - colX[0]!,
    height: 24,
  };

  const edges = routeDesktopEdges(
    model,
    cellsById,
    nodesById,
    corridorCenterX,
    gutterCenterY,
  );

  const maxX = totalGridRight + MATRIX_MARGIN;
  const maxY = bottomBeforeMargin + MATRIX_MARGIN;

  return {
    orientation: 'horizontal',
    columnHeaders,
    rowHeaders,
    cells,
    cellsById,
    nodesById,
    edges,
    oobDividerRect,
    oobCollapsed,
    bounds: {
      minX: 0,
      minY: 0,
      maxX,
      maxY,
      width: maxX,
      height: maxY,
    },
  };
}
