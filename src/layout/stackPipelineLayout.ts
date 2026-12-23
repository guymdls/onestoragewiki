import type { DetectedNandArray } from '../lib/nandHierarchy';
import type {
  PipelineConnection,
  PipelineGraph,
  PipelineNodeItem,
  PipelineStage,
} from '../lib/pipelineModel';

export type PipelineLayoutOrientation = 'horizontal' | 'vertical';

export interface PipelineRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PipelinePoint {
  x: number;
  y: number;
}

export interface PipelineGroupHeaderLayout {
  groupLabel: string;
  rect: PipelineRect;
}

export interface PipelineNodeLayout {
  id: string;
  stageId: string;
  item: PipelineNodeItem;
  rect: PipelineRect;
  center: PipelinePoint;
  leftAnchor: PipelinePoint;
  rightAnchor: PipelinePoint;
  topAnchor: PipelinePoint;
  bottomAnchor: PipelinePoint;
}

export interface PipelineStageLayout {
  id: string;
  stage: PipelineStage;
  lane: 'main' | 'sideband';
  isCompactSideband: boolean;
  columnCount: 1 | 2;
  rect: PipelineRect;
  headerRect: PipelineRect;
  footerRect: PipelineRect | null;
  groupHeaders: PipelineGroupHeaderLayout[];
  nodes: PipelineNodeLayout[];
}

export interface PipelineEdgeLayout {
  id: string;
  connection: PipelineConnection;
  points: PipelinePoint[];
  svgPath: string;
  labelPoint: PipelinePoint;
  labelWidth: number;
  labelHeight: number;
  labelRect: PipelineRect;
  fromStageId: string;
  toStageId: string;
  fromNodeId: string | null;
  toNodeId: string | null;
  isSideband: boolean;
  isAdjacentMain: boolean;
  stageSpan: number;
  isReverseFlow: boolean;
}

export interface PipelineLayoutBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface PipelineNandBayLayout {
  nand: DetectedNandArray;
  hostStageId: string;
  rect: PipelineRect;
  connectorPoints: PipelinePoint[];
  connectorPath: string;
  connectorLabel: string;
  connectorLabelPoint: PipelinePoint;
  busId: string | null;
}

export interface PipelineLayoutResult {
  orientation: PipelineLayoutOrientation;
  mainStages: PipelineStageLayout[];
  sidebandStages: PipelineStageLayout[];
  nandBay: PipelineNandBayLayout | null;
  stagesById: Record<string, PipelineStageLayout>;
  nodesById: Record<string, PipelineNodeLayout>;
  edges: PipelineEdgeLayout[];
  sidebandDividerY: number | null;
  sidebandCenterX: number | null;
  bounds: PipelineLayoutBounds;
}

export interface ComputeStackPipelineLayoutOptions {
  orientation?: PipelineLayoutOrientation;
  /** Target column width for compact vertical (mobile) layout (default 352px). */
  compactWidth?: number;
  /** Horizontal stage column width when collapsed (clamped to >= 224px, default 224px). */
  collapsedStageWidth?: number;
  /** Horizontal stage column width when expanded in 1-col mode (clamped to >= 276px, default 280px). */
  expandedStageWidth?: number;
  /** Horizontal stage column width when expanded in 2-col grid mode (default 468px). */
  expandedGridStageWidth?: number;
  /** Horizontal corridor gap between adjacent main stages (default 56px). */
  stageGapX?: number;
  /** When true, the embedded 3D NAND Cutaway bay folds into a compact summary pad. */
  nandBayFolded?: boolean;
  /** When true, the sideband rail folds into a compact collapsible bar beneath the main flow. */
  sidebandCollapsed?: boolean;
}

export const MIN_COLLAPSED_STAGE_WIDTH = 224;
export const MIN_EXPANDED_STAGE_WIDTH = 276;
export const EXPANDED_GRID_STAGE_WIDTH = 468;

const DEFAULT_COLLAPSED_WIDTH = 224;
const DEFAULT_EXPANDED_WIDTH = 280;
const DEFAULT_COMPACT_WIDTH = 352;
const DEFAULT_STAGE_GAP_X = 56;
const COMPACT_SIDEBAND_WIDTH = 440;
const VERTICAL_STAGE_GAP_Y = 42;
const NAND_BAY_WIDTH = 440;
const NAND_BAY_FOLDED_WIDTH = 248;
const NAND_BAY_FOLDED_HEIGHT = 216;
const NAND_BAY_HEADER_CHROME_H = 34;
const NAND_BAY_ASPECT_H_OVER_W = 420 / 640;
const NAND_BAY_GAP_X = 128;

function deriveNandConnectorLabel(nand: DetectedNandArray): string {
  const bus = nand.busFromController;
  if (bus?.interconnectType?.trim()) {
    return bus.interconnectType.trim();
  }
  if (bus?.label?.trim()) {
    return bus.label.trim();
  }
  return 'ONFI / Toggle Flash Channels';
}

const STAGE_PADDING_X = 10;
const STAGE_PADDING_BOTTOM = 10;
const CARD_GAP_Y = 8;
const GRID_GAP_X = 8;
const GROUP_HEADER_HEIGHT = 20;
const GROUP_HEADER_GAP_Y = 5;
const FOOTER_HEIGHT = 30;
const FOOTER_GAP_Y = 8;
const SIDEBAND_STAGE_GAP_X = 32;
const CANVAS_MARGIN = 20;
const LABEL_HEIGHT = 20;

function estimateWrappedLines(text: string, charsPerLine: number, maxLines: number): number {
  const clean = text.trim();
  if (!clean) return 0;
  const limit = Math.max(10, Math.floor(charsPerLine));
  const words = clean.split(/\s+/);
  let lines = 1;
  let lineLen = 0;

  for (const word of words) {
    if (lineLen === 0) {
      lineLen = word.length;
      if (word.length > limit) {
        lines += Math.floor((word.length - 1) / limit);
        lineLen = ((word.length - 1) % limit) + 1;
      }
    } else if (lineLen + 1 + word.length <= limit) {
      lineLen += 1 + word.length;
    } else {
      lines += 1;
      lineLen = word.length;
      if (word.length > limit) {
        lines += Math.floor((word.length - 1) / limit);
        lineLen = ((word.length - 1) % limit) + 1;
      }
    }
  }

  return Math.max(1, Math.min(maxLines, lines));
}

function estimateStageHeaderHeight(
  stage: PipelineStage,
  stageWidth: number,
  isCompactSideband = false,
): number {
  const innerW = Math.max(150, stageWidth - STAGE_PADDING_X * 2 - 4);
  const titleLines = estimateWrappedLines(stage.title, innerW / 7.8, 3);
  const subtitleLines = estimateWrappedLines(stage.subtitle, innerW / 6.0, 2);
  const hasLayerTags = stage.activeLayerTags.length > 0;
  const hasSpecBadges = stage.specBadges.length > 0;
  const hasHeadlineMetrics = stage.headlineMetrics.length > 0;
  if (isCompactSideband) {
    // Accent bar + compact top badge row + wrapped title + 1-line subtitle + optional spec/KPI/layer tags
    return (
      30 +
      titleLines * 18 +
      (subtitleLines > 0 ? 2 + subtitleLines * 14 : 0) +
      (hasSpecBadges || hasHeadlineMetrics ? 20 : 0) +
      (hasLayerTags ? 20 : 0) +
      6
    );
  }
  // Top badge row (22px) + title lines + subtitle lines + spec/KPI chip row + optional tag row + crisp padding
  return (
    32 +
    titleLines * 18 +
    (subtitleLines > 0 ? 2 + subtitleLines * 14.5 : 0) +
    (hasSpecBadges ? 20 : 0) +
    (hasHeadlineMetrics ? 20 : 0) +
    (hasLayerTags ? 22 : 0) +
    8
  );
}

function estimateNodeCardHeight(item: PipelineNodeItem, cardWidth: number): number {
  const innerW = Math.max(140, cardWidth - 20);
  const titleLines = estimateWrappedLines(item.title, innerW / 7.1, 4);
  const subtitleLines = estimateWrappedLines(item.subtitle, innerW / 5.9, 3);
  const hasMetrics = item.headlineMetrics.length > 0;
  // Top badge/status row (18px) + title lines + subtitle lines + optional KPI chip row + compact crisp padding
  return (
    26 +
    titleLines * 16.5 +
    (subtitleLines > 0 ? 2 + subtitleLines * 14 : 0) +
    (hasMetrics ? 22 : 0) +
    8
  );
}

function makeNodeLayout(
  item: PipelineNodeItem,
  stageId: string,
  rect: PipelineRect,
): PipelineNodeLayout {
  const cy = rect.y + rect.height * 0.5;
  const cx = rect.x + rect.width * 0.5;
  return {
    id: item.id,
    stageId,
    item,
    rect,
    center: { x: cx, y: cy },
    leftAnchor: { x: rect.x, y: cy },
    rightAnchor: { x: rect.x + rect.width, y: cy },
    topAnchor: { x: cx, y: rect.y },
    bottomAnchor: { x: cx, y: rect.y + rect.height },
  };
}

function layoutCompactSidebandStage(
  stage: PipelineStage,
  x: number,
  y: number,
  width: number,
): PipelineStageLayout {
  const headerHeight = estimateStageHeaderHeight(stage, width, true);
  const headerRect: PipelineRect = { x, y, width, height: headerHeight };

  const cardX = x + STAGE_PADDING_X;
  const areaWidth = width - STAGE_PADDING_X * 2;
  let cursorY = y + headerHeight + 4;

  // Compact horizontal chip flow for top 2–3 inline blocks
  const chipHeight = 24;
  const chipGapX = 6;
  const chipGapY = 6;
  let rowX = cardX;
  const nodes: PipelineNodeLayout[] = [];

  for (let i = 0; i < stage.visibleNodes.length; i += 1) {
    const item = stage.visibleNodes[i];
    const chipLabel = item.entity.shortLabel || item.title;
    const estW = Math.min(areaWidth, Math.max(82, chipLabel.length * 6.4 + 34));
    if (i > 0 && rowX + estW > cardX + areaWidth) {
      rowX = cardX;
      cursorY += chipHeight + chipGapY;
    }
    const rect: PipelineRect = {
      x: rowX,
      y: cursorY,
      width: estW,
      height: chipHeight,
    };
    nodes.push(makeNodeLayout(item, stage.id, rect));
    rowX += estW + chipGapX;
  }

  if (stage.visibleNodes.length > 0) {
    cursorY += chipHeight;
  }

  let footerRect: PipelineRect | null = null;
  const needsFooter = stage.hiddenActiveNodeCount > 0 || stage.isExpanded;
  if (needsFooter) {
    cursorY += 8;
    const compactFooterH = 28;
    footerRect = {
      x: cardX,
      y: cursorY,
      width: areaWidth,
      height: compactFooterH,
    };
    cursorY += compactFooterH;
  }

  const totalHeight = Math.max(124, cursorY - y + STAGE_PADDING_BOTTOM);

  return {
    id: stage.id,
    stage,
    lane: stage.lane,
    isCompactSideband: true,
    columnCount: 1,
    rect: { x, y, width, height: totalHeight },
    headerRect,
    footerRect,
    groupHeaders: [],
    nodes,
  };
}

function layoutSingleStage(
  stage: PipelineStage,
  x: number,
  y: number,
  width: number,
  columnCount: 1 | 2 = 1,
): PipelineStageLayout {
  if (stage.lane === 'sideband' && !stage.isExpanded) {
    return layoutCompactSidebandStage(stage, x, y, width);
  }

  const headerHeight = estimateStageHeaderHeight(stage, width, false);
  const headerRect: PipelineRect = { x, y, width, height: headerHeight };

  const areaWidth = width - STAGE_PADDING_X * 2;
  const cardX = x + STAGE_PADDING_X;
  let cursorY = y + headerHeight + 6;

  const groupHeaders: PipelineGroupHeaderLayout[] = [];
  const nodes: PipelineNodeLayout[] = [];

  if (columnCount === 2) {
    const colWidth = (areaWidth - GRID_GAP_X) * 0.5;
    // Partition visible nodes into group runs so col-span-2 group headers start on clean full rows
    const segments: Array<{
      groupLabel: string | null;
      items: PipelineNodeItem[];
    }> = [];
    let currentSeg: { groupLabel: string | null; items: PipelineNodeItem[] } | null = null;

    for (const item of stage.visibleNodes) {
      const grp = stage.isExpanded ? item.groupLabel : null;
      if (!currentSeg || currentSeg.groupLabel !== grp) {
        currentSeg = { groupLabel: grp, items: [item] };
        segments.push(currentSeg);
      } else {
        currentSeg.items.push(item);
      }
    }

    for (let sIdx = 0; sIdx < segments.length; sIdx += 1) {
      const seg = segments[sIdx];
      if (seg.groupLabel) {
        if (sIdx > 0) {
          cursorY += 4;
        }
        groupHeaders.push({
          groupLabel: seg.groupLabel,
          rect: {
            x: cardX,
            y: cursorY,
            width: areaWidth,
            height: GROUP_HEADER_HEIGHT,
          },
        });
        cursorY += GROUP_HEADER_HEIGHT + GROUP_HEADER_GAP_Y;
      }

      for (let i = 0; i < seg.items.length; i += 2) {
        const leftItem = seg.items[i];
        const rightItem = seg.items[i + 1] ?? null;
        const leftH = estimateNodeCardHeight(leftItem, colWidth);
        const rightH = rightItem ? estimateNodeCardHeight(rightItem, colWidth) : 0;
        const rowH = Math.max(leftH, rightH);

        nodes.push(
          makeNodeLayout(leftItem, stage.id, {
            x: cardX,
            y: cursorY,
            width: colWidth,
            height: rowH,
          }),
        );
        if (rightItem) {
          nodes.push(
            makeNodeLayout(rightItem, stage.id, {
              x: cardX + colWidth + GRID_GAP_X,
              y: cursorY,
              width: colWidth,
              height: rowH,
            }),
          );
        }

        cursorY += rowH;
        const hasMoreRowsInSeg = i + 2 < seg.items.length;
        const hasMoreSegs = sIdx < segments.length - 1;
        if (hasMoreRowsInSeg || hasMoreSegs) {
          cursorY += CARD_GAP_Y;
        }
      }
    }
  } else {
    let lastGroup: string | null = null;
    for (let i = 0; i < stage.visibleNodes.length; i += 1) {
      const item = stage.visibleNodes[i];
      if (stage.isExpanded && item.groupLabel && item.groupLabel !== lastGroup) {
        if (i > 0) {
          cursorY += 4;
        }
        groupHeaders.push({
          groupLabel: item.groupLabel,
          rect: {
            x: cardX,
            y: cursorY,
            width: areaWidth,
            height: GROUP_HEADER_HEIGHT,
          },
        });
        cursorY += GROUP_HEADER_HEIGHT + GROUP_HEADER_GAP_Y;
        lastGroup = item.groupLabel;
      } else if (stage.isExpanded && !item.groupLabel) {
        lastGroup = null;
      }

      const cardHeight = estimateNodeCardHeight(item, areaWidth);
      nodes.push(
        makeNodeLayout(item, stage.id, {
          x: cardX,
          y: cursorY,
          width: areaWidth,
          height: cardHeight,
        }),
      );

      cursorY += cardHeight;
      if (i < stage.visibleNodes.length - 1) {
        cursorY += CARD_GAP_Y;
      }
    }
  }

  let footerRect: PipelineRect | null = null;
  const needsFooter = stage.hiddenActiveNodeCount > 0 || stage.isExpanded;
  if (needsFooter) {
    cursorY += FOOTER_GAP_Y;
    footerRect = {
      x: cardX,
      y: cursorY,
      width: areaWidth,
      height: FOOTER_HEIGHT,
    };
    cursorY += FOOTER_HEIGHT;
  }

  const totalHeight = Math.max(headerHeight + 44, cursorY - y + STAGE_PADDING_BOTTOM);

  return {
    id: stage.id,
    stage,
    lane: stage.lane,
    isCompactSideband: false,
    columnCount,
    rect: { x, y, width, height: totalHeight },
    headerRect,
    footerRect,
    groupHeaders,
    nodes,
  };
}

/**
 * Converts an orthogonal polyline into an SVG path string with crisp rounded corners.
 */
export function buildRoundedPipelinePath(
  points: PipelinePoint[],
  cornerRadius = 8,
): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  }

  // Collapse duplicate consecutive points
  const deduped: PipelinePoint[] = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const prev = deduped[deduped.length - 1];
    if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.5) {
      deduped.push(points[i]);
    }
  }
  if (deduped.length < 2) {
    return `M ${deduped[0].x.toFixed(1)} ${deduped[0].y.toFixed(1)}`;
  }

  const fmt = (n: number) => Number(n.toFixed(1));
  const cmds: string[] = [`M ${fmt(deduped[0].x)} ${fmt(deduped[0].y)}`];

  for (let i = 1; i < deduped.length - 1; i += 1) {
    const prev = deduped[i - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const cross = Math.abs(v1x * v2y - v1y * v2x);

    if (len1 < 1 || len2 < 1 || cross < 0.5) {
      cmds.push(`L ${fmt(curr.x)} ${fmt(curr.y)}`);
      continue;
    }

    const r = Math.min(cornerRadius, len1 * 0.42, len2 * 0.42);
    const bx = curr.x - (v1x / len1) * r;
    const by = curr.y - (v1y / len1) * r;
    const ax = curr.x + (v2x / len2) * r;
    const ay = curr.y + (v2y / len2) * r;

    cmds.push(`L ${fmt(bx)} ${fmt(by)}`);
    cmds.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(ax)} ${fmt(ay)}`);
  }

  const last = deduped[deduped.length - 1];
  cmds.push(`L ${fmt(last.x)} ${fmt(last.y)}`);
  return cmds.join(' ');
}

function rectsOverlap(a: PipelineRect, b: PipelineRect, pad = 4): boolean {
  return (
    a.x - pad < b.x + b.width &&
    a.x + a.width + pad > b.x &&
    a.y - pad < b.y + b.height &&
    a.y + a.height + pad > b.y
  );
}

function pickBestLabelAnchor(points: PipelinePoint[]): PipelinePoint {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  // Prefer the longest horizontal segment (so pills sit cleanly along a rail),
  // falling back to the overall longest segment.
  let bestHorizontalIdx = -1;
  let bestHorizontalLen = -1;
  let bestOverallIdx = 0;
  let bestOverallLen = -1;

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const isHoriz = Math.abs(b.y - a.y) < 1 && Math.abs(b.x - a.x) > 12;
    if (isHoriz && len > bestHorizontalLen) {
      bestHorizontalLen = len;
      bestHorizontalIdx = i;
    }
    if (len > bestOverallLen) {
      bestOverallLen = len;
      bestOverallIdx = i;
    }
  }

  const segIdx =
    bestHorizontalIdx >= 0 && bestHorizontalLen >= 42
      ? bestHorizontalIdx
      : bestOverallIdx;
  const a = points[segIdx];
  const b = points[segIdx + 1];
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
  };
}

function resolveCollisionFreeLabelRect(
  anchor: PipelinePoint,
  labelWidth: number,
  labelHeight: number,
  stageRects: PipelineRect[],
  placedLabelRects: PipelineRect[],
  avoidStages = true,
): { point: PipelinePoint; rect: PipelineRect } {
  const makeRect = (cx: number, cy: number): PipelineRect => ({
    x: cx - labelWidth * 0.5,
    y: cy - labelHeight * 0.5,
    width: labelWidth,
    height: labelHeight,
  });

  const offsets: Array<[number, number]> = avoidStages
    ? [
        [0, 0],
        [44, 0],
        [-44, 0],
        [0, -22],
        [0, 22],
        [88, 0],
        [-88, 0],
        [44, -22],
        [-44, -22],
        [44, 22],
        [-44, 22],
        [132, 0],
        [-132, 0],
        [0, -44],
        [0, 44],
      ]
    : [
        [0, -14],
        [0, 14],
        [0, 0],
        [0, -36],
        [0, 36],
        [0, -58],
        [0, 58],
        [0, -80],
        [0, 80],
      ];

  for (const [dx, dy] of offsets) {
    const cx = anchor.x + dx;
    const cy = anchor.y + dy;
    const candidate = makeRect(cx, cy);
    const hitsLabel = placedLabelRects.some((r) => rectsOverlap(candidate, r, 4));
    if (hitsLabel) continue;
    const hitsStage =
      avoidStages && stageRects.some((r) => rectsOverlap(candidate, r, 3));
    if (hitsStage) continue;
    return { point: { x: cx, y: cy }, rect: candidate };
  }

  // Secondary pass: keep close to the wire while avoiding overlap with other labels
  const nearOffsets: Array<[number, number]> = [
    [0, -16],
    [0, 16],
    [48, -16],
    [-48, -16],
    [48, 16],
    [-48, 16],
    [0, -40],
    [0, 40],
  ];
  for (const [dx, dy] of nearOffsets) {
    const cx = anchor.x + dx;
    const cy = anchor.y + dy;
    const candidate = makeRect(cx, cy);
    if (!placedLabelRects.some((r) => rectsOverlap(candidate, r, 4))) {
      return { point: { x: cx, y: cy }, rect: candidate };
    }
  }

  // Fallback: avoid overlapping other placed labels even if space is tight
  for (let step = 1; step <= 14; step += 1) {
    for (const sign of [1, -1]) {
      const cy = anchor.y + sign * step * 24;
      const candidate = makeRect(anchor.x, cy);
      if (!placedLabelRects.some((r) => rectsOverlap(candidate, r, 4))) {
        return { point: { x: anchor.x, y: cy }, rect: candidate };
      }
    }
  }

  return {
    point: anchor,
    rect: makeRect(anchor.x, anchor.y),
  };
}

function assignIntervalTracks(
  intervals: Array<{ id: string; minX: number; maxX: number }>,
  padX = 18,
): { trackById: Map<string, number>; trackCount: number } {
  const sorted = [...intervals].sort(
    (a, b) => a.minX - b.minX || (a.maxX - a.minX) - (b.maxX - b.minX) || a.id.localeCompare(b.id),
  );
  const trackEnds: number[] = [];
  const trackById = new Map<string, number>();

  for (const item of sorted) {
    let assigned = -1;
    for (let t = 0; t < trackEnds.length; t += 1) {
      if (trackEnds[t] + padX <= item.minX) {
        assigned = t;
        trackEnds[t] = item.maxX;
        break;
      }
    }
    if (assigned < 0) {
      assigned = trackEnds.length;
      trackEnds.push(item.maxX);
    }
    trackById.set(item.id, assigned);
  }

  return { trackById, trackCount: trackEnds.length };
}

function computeBounds(
  stages: PipelineStageLayout[],
  edges: PipelineEdgeLayout[],
  nandBay: PipelineNandBayLayout | null = null,
): PipelineLayoutBounds {
  if (stages.length === 0 && !nandBay) {
    return { minX: 0, minY: 0, maxX: 600, maxY: 320, width: 600, height: 320 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includeRect = (r: PipelineRect) => {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  };

  for (const s of stages) {
    includeRect(s.rect);
  }
  if (nandBay) {
    includeRect(nandBay.rect);
    for (const pt of nandBay.connectorPoints) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  for (const e of edges) {
    for (const pt of e.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const paddedMinX = minX - CANVAS_MARGIN;
  const paddedMinY = minY - CANVAS_MARGIN;
  const paddedMaxX = maxX + CANVAS_MARGIN;
  const paddedMaxY = maxY + CANVAS_MARGIN;

  return {
    minX: paddedMinX,
    minY: paddedMinY,
    maxX: paddedMaxX,
    maxY: paddedMaxY,
    width: Math.max(1, paddedMaxX - paddedMinX),
    height: Math.max(1, paddedMaxY - paddedMinY),
  };
}

function shouldUseTwoColumnGrid(stage: PipelineStage): boolean {
  if (!stage.isExpanded) return false;
  if (stage.visibleNodes.length > 6) return true;
  if (stage.lane === 'sideband' && stage.visibleNodes.length >= 2) return true;
  return false;
}

function layoutHorizontalPipeline(
  graph: PipelineGraph,
  collapsedWidth: number,
  expandedWidth: number,
  expandedGridWidth: number,
  stageGapX: number,
  nandBayFolded = false,
  sidebandCollapsed = false,
): PipelineLayoutResult {
  const mainOrderById = new Map<string, number>();
  graph.mainStages.forEach((s, i) => mainOrderById.set(s.id, i));

  // Precompute horizontal X positions for main stages so skip intervals can be packed accurately
  const mainMetrics: Array<{
    stage: PipelineStage;
    x: number;
    width: number;
    cols: 1 | 2;
    centerX: number;
  }> = [];
  let preCursorX = CANVAS_MARGIN;
  for (const stage of graph.mainStages) {
    const useTwoCol = shouldUseTwoColumnGrid(stage);
    const width = stage.isExpanded
      ? useTwoCol
        ? expandedGridWidth
        : expandedWidth
      : collapsedWidth;
    mainMetrics.push({
      stage,
      x: preCursorX,
      width,
      cols: useTwoCol ? 2 : 1,
      centerX: preCursorX + width * 0.5,
    });
    preCursorX += width + stageGapX;
  }

  const mainCenterXById = new Map<string, number>();
  for (const m of mainMetrics) {
    mainCenterXById.set(m.stage.id, m.centerX);
  }

  // Pack forward-skip and reverse-skip intervals to keep top/bottom corridors compact & non-overlapping
  const forwardSkipIntervals: Array<{ id: string; minX: number; maxX: number }> = [];
  const reverseSkipIntervals: Array<{ id: string; minX: number; maxX: number }> = [];

  for (const conn of graph.connections) {
    const fIdx = mainOrderById.get(conn.fromStageId);
    const tIdx = mainOrderById.get(conn.toStageId);
    if (fIdx !== undefined && tIdx !== undefined && Math.abs(tIdx - fIdx) > 1) {
      const fx = mainCenterXById.get(conn.fromStageId) ?? 0;
      const tx = mainCenterXById.get(conn.toStageId) ?? 0;
      const interval = { id: conn.id, minX: Math.min(fx, tx), maxX: Math.max(fx, tx) };
      if (tIdx > fIdx) forwardSkipIntervals.push(interval);
      else reverseSkipIntervals.push(interval);
    }
  }

  const topTracks = assignIntervalTracks(forwardSkipIntervals, 20);
  const revTracks = assignIntervalTracks(reverseSkipIntervals, 20);

  const TOP_CLEARANCE = 20;
  const TOP_TRACK_STEP = 10;
  const topCorridorHeight =
    topTracks.trackCount > 0
      ? TOP_CLEARANCE + (topTracks.trackCount - 1) * TOP_TRACK_STEP + 12
      : 8;
  const mainTopY = CANVAS_MARGIN + topCorridorHeight;

  // 1. Place main stages left-to-right with zero overlap
  const mainStages: PipelineStageLayout[] = mainMetrics.map((m) =>
    layoutSingleStage(m.stage, m.x, mainTopY, m.width, m.cols),
  );

  // 1b. Place embedded 3D NAND Flash Array cutaway bay right after the SSD Controller SoC stage
  let nandBay: PipelineNandBayLayout | null = null;
  if (graph.nandArray && mainStages.length > 0) {
    const hostStageLayout =
      mainStages.find((s) => s.id === graph.nandArray!.hostChassisRootId) ??
      mainStages[mainStages.length - 1];
    const rightmostMainX =
      mainStages[mainStages.length - 1].rect.x +
      mainStages[mainStages.length - 1].rect.width;
    const nandW = nandBayFolded ? NAND_BAY_FOLDED_WIDTH : NAND_BAY_WIDTH;
    const nandH = nandBayFolded
      ? NAND_BAY_FOLDED_HEIGHT
      : Math.round(nandW * NAND_BAY_ASPECT_H_OVER_W) + NAND_BAY_HEADER_CHROME_H;
    const nandRect: PipelineRect = {
      x: rightmostMainX + NAND_BAY_GAP_X,
      y: mainTopY,
      width: nandW,
      height: nandH,
    };

    const channelNodeLayout = graph.nandArray.channelEntity
      ? hostStageLayout.nodes.find((n) => n.id === graph.nandArray!.channelEntity!.id)
      : undefined;
    const startX = hostStageLayout.rect.x + hostStageLayout.rect.width;
    const startY = channelNodeLayout
      ? channelNodeLayout.center.y
      : hostStageLayout.rect.y + Math.min(hostStageLayout.rect.height * 0.5, nandH * 0.44);
    const endX = nandRect.x;
    const endY = nandRect.y + nandH * 0.44;

    const connectorPoints: PipelinePoint[] =
      Math.abs(startY - endY) < 2
        ? [
            { x: startX, y: startY },
            { x: endX, y: endY },
          ]
        : [
            { x: startX, y: startY },
            { x: (startX + endX) * 0.5, y: startY },
            { x: (startX + endX) * 0.5, y: endY },
            { x: endX, y: endY },
          ];

    nandBay = {
      nand: graph.nandArray,
      hostStageId: hostStageLayout.id,
      rect: nandRect,
      connectorPoints,
      connectorPath: buildRoundedPipelinePath(connectorPoints, 8),
      connectorLabel: deriveNandConnectorLabel(graph.nandArray),
      connectorLabelPoint: {
        x: (startX + endX) * 0.5,
        y: (startY + endY) * 0.5,
      },
      busId: graph.nandArray.busFromController?.id ?? null,
    };
  }

  const mainStagesMaxY =
    mainStages.length > 0
      ? Math.max(...mainStages.map((s) => s.rect.y + s.rect.height))
      : mainTopY + 180;
  const mainMaxY = nandBay
    ? Math.max(mainStagesMaxY, nandBay.rect.y + nandBay.rect.height)
    : mainStagesMaxY;
  const mainRightX = nandBay
    ? nandBay.rect.x + nandBay.rect.width
    : mainStages.length > 0
      ? mainStages[mainStages.length - 1].rect.x +
        mainStages[mainStages.length - 1].rect.width
      : CANVAS_MARGIN + collapsedWidth;

  // Order sideband stages by average X of connected main stages so cables drop cleanly
  const orderedSidebandInput = [...graph.sidebandStages].sort((a, b) => {
    const avgX = (stageId: string): number => {
      const xs: number[] = [];
      for (const conn of graph.connections) {
        if (conn.fromStageId === stageId && mainCenterXById.has(conn.toStageId)) {
          xs.push(mainCenterXById.get(conn.toStageId)!);
        } else if (conn.toStageId === stageId && mainCenterXById.has(conn.fromStageId)) {
          xs.push(mainCenterXById.get(conn.fromStageId)!);
        }
      }
      if (xs.length === 0) return Infinity;
      return xs.reduce((s, v) => s + v, 0) / xs.length;
    };
    const diff = avgX(a.id) - avgX(b.id);
    if (Number.isFinite(diff) && Math.abs(diff) > 1) return diff;
    return a.order - b.order;
  });

  // Precompute centered sideband X positions so main <-> sideband busway tracks pack cleanly
  const sidebandMetrics: Array<{
    stage: PipelineStage;
    x: number;
    width: number;
    cols: 1 | 2;
    centerX: number;
  }> = [];
  const sidebandWidths = orderedSidebandInput.map((s) => {
    if (!s.isExpanded) return COMPACT_SIDEBAND_WIDTH;
    return shouldUseTwoColumnGrid(s) ? expandedGridWidth : expandedWidth;
  });
  const totalSidebandW =
    sidebandWidths.reduce((sum, w) => sum + w, 0) +
    Math.max(0, orderedSidebandInput.length - 1) * SIDEBAND_STAGE_GAP_X;
  const mainSpanW = Math.max(0, mainRightX - CANVAS_MARGIN);
  let sbCursorX =
    totalSidebandW < mainSpanW
      ? CANVAS_MARGIN + (mainSpanW - totalSidebandW) * 0.5
      : CANVAS_MARGIN;

  for (let i = 0; i < orderedSidebandInput.length; i += 1) {
    const stage = orderedSidebandInput[i];
    const width = sidebandWidths[i];
    const cols: 1 | 2 = shouldUseTwoColumnGrid(stage) ? 2 : 1;
    sidebandMetrics.push({
      stage,
      x: sbCursorX,
      width,
      cols,
      centerX: sbCursorX + width * 0.5,
    });
    sbCursorX += width + SIDEBAND_STAGE_GAP_X;
  }

  const sidebandCenterXById = new Map<string, number>();
  for (const m of sidebandMetrics) {
    sidebandCenterXById.set(m.stage.id, m.centerX);
  }

  const sidebandConnIntervals: Array<{ id: string; minX: number; maxX: number }> = [];
  for (const conn of graph.connections) {
    const fromInMain = mainCenterXById.has(conn.fromStageId);
    const toInMain = mainCenterXById.has(conn.toStageId);
    if (fromInMain !== toInMain) {
      const fx =
        mainCenterXById.get(conn.fromStageId) ??
        sidebandCenterXById.get(conn.fromStageId) ??
        0;
      const tx =
        mainCenterXById.get(conn.toStageId) ??
        sidebandCenterXById.get(conn.toStageId) ??
        0;
      sidebandConnIntervals.push({
        id: conn.id,
        minX: Math.min(fx, tx),
        maxX: Math.max(fx, tx),
      });
    }
  }
  const sbTracks = assignIntervalTracks(sidebandConnIntervals, 18);

  // 2. Reserve clean lower bypass & sideband routing corridor below main pipeline
  const BOTTOM_CLEARANCE = 18;
  const BOTTOM_TRACK_STEP = 10;
  const reverseBandHeight =
    revTracks.trackCount > 0
      ? BOTTOM_CLEARANCE + (revTracks.trackCount - 1) * BOTTOM_TRACK_STEP + 12
      : 0;

  const sidebandDividerY =
    graph.sidebandStages.length > 0
      ? mainMaxY + Math.max(22, reverseBandHeight + 14)
      : null;

  const SIDEBAND_BUS_TOP_OFFSET = 18;
  const SIDEBAND_TRACK_STEP = 8;
  const sidebandBusHeight =
    sbTracks.trackCount > 0
      ? SIDEBAND_BUS_TOP_OFFSET + (sbTracks.trackCount - 1) * SIDEBAND_TRACK_STEP + 14
      : 22;

  const sidebandTopY =
    sidebandDividerY !== null ? sidebandDividerY + sidebandBusHeight : mainMaxY + 28;

  // 3. Place sideband stages centered directly beneath the main pipeline (omitted when sidebandCollapsed=true)
  const sidebandStages: PipelineStageLayout[] = sidebandCollapsed
    ? []
    : sidebandMetrics.map((m) =>
        layoutSingleStage(m.stage, m.x, sidebandTopY, m.width, m.cols),
      );

  const sidebandCenterX =
    sidebandStages.length > 0
      ? (sidebandStages[0].rect.x +
          (sidebandStages[sidebandStages.length - 1].rect.x +
            sidebandStages[sidebandStages.length - 1].rect.width)) *
        0.5
      : graph.sidebandStages.length > 0
        ? (CANVAS_MARGIN + mainRightX) * 0.5
        : null;

  const allStageLayouts = [...mainStages, ...sidebandStages];
  const stagesById: Record<string, PipelineStageLayout> = {};
  const nodesById: Record<string, PipelineNodeLayout> = {};
  for (const s of allStageLayouts) {
    stagesById[s.id] = s;
    for (const n of s.nodes) {
      nodesById[n.id] = n;
    }
  }

  // 4. Route orthogonal edges with staggered lanes so wires never slice through stage titles or cards
  const adjacentGapCount = new Map<string, number>();
  const adjacentGapUsed = new Map<string, number>();

  for (const conn of graph.connections) {
    const fIdx = mainOrderById.get(conn.fromStageId);
    const tIdx = mainOrderById.get(conn.toStageId);
    if (fIdx !== undefined && tIdx !== undefined && Math.abs(tIdx - fIdx) === 1) {
      const gapKey = `${Math.min(fIdx, tIdx)}-${Math.max(fIdx, tIdx)}`;
      adjacentGapCount.set(gapKey, (adjacentGapCount.get(gapKey) ?? 0) + 1);
    }
  }

  const stagePortCountTop = new Map<string, number>();
  const stagePortCountBottom = new Map<string, number>();

  const nextStageXSlot = (
    stageLayout: PipelineStageLayout,
    map: Map<string, number>,
  ): number => {
    const idx = map.get(stageLayout.id) ?? 0;
    map.set(stageLayout.id, idx + 1);
    const usable = Math.max(36, stageLayout.rect.width - 44);
    const step = 18;
    const offset = (idx % 2 === 0 ? 1 : -1) * Math.ceil(idx / 2) * step;
    const rawX = stageLayout.rect.x + stageLayout.rect.width * 0.5 + offset;
    return Math.max(
      stageLayout.rect.x + 22,
      Math.min(stageLayout.rect.x + 22 + usable, rawX),
    );
  };

  const stageRects = allStageLayouts.map((s) => s.rect);
  const placedLabelRects: PipelineRect[] = [];
  const edges: PipelineEdgeLayout[] = [];

  for (const conn of graph.connections) {
    const fromStage = stagesById[conn.fromStageId];
    const toStage = stagesById[conn.toStageId];
    if (!fromStage || !toStage) continue;

    const fromNode = conn.fromNodeId ? nodesById[conn.fromNodeId] : undefined;
    const toNode = conn.toNodeId ? nodesById[conn.toNodeId] : undefined;

    const fIdx = mainOrderById.get(conn.fromStageId);
    const tIdx = mainOrderById.get(conn.toStageId);
    const isBothMain = fIdx !== undefined && tIdx !== undefined;
    const isSideband = !isBothMain;
    const stageSpan = isBothMain ? Math.abs(tIdx - fIdx) : 0;
    const isAdjacentMain = isBothMain && stageSpan === 1;
    const isReverseFlow = isBothMain ? tIdx < fIdx : fromStage.lane === 'sideband';

    let points: PipelinePoint[];

    if (isAdjacentMain) {
      // Adjacent main stages: route crisply through the inter-stage corridor gap
      const forward = tIdx > fIdx;
      const leftStage = forward ? fromStage : toStage;
      const rightStage = forward ? toStage : fromStage;
      const gapLeft = leftStage.rect.x + leftStage.rect.width;
      const gapRight = rightStage.rect.x;
      const gapKey = `${Math.min(fIdx, tIdx)}-${Math.max(fIdx, tIdx)}`;
      const totalInGap = adjacentGapCount.get(gapKey) ?? 1;
      const slot = adjacentGapUsed.get(gapKey) ?? 0;
      adjacentGapUsed.set(gapKey, slot + 1);

      const startX = forward ? gapLeft : gapRight;
      const endX = forward ? gapRight : gapLeft;
      const fallbackStartY =
        fromStage.headerRect.y +
        fromStage.headerRect.height +
        24 +
        (slot % 4) * 24;
      const fallbackEndY =
        toStage.headerRect.y +
        toStage.headerRect.height +
        24 +
        (slot % 4) * 24;
      const startY = Math.min(
        fromStage.rect.y + fromStage.rect.height - 14,
        fromNode ? fromNode.center.y : fallbackStartY,
      );
      const endY = Math.min(
        toStage.rect.y + toStage.rect.height - 14,
        toNode ? toNode.center.y : fallbackEndY,
      );

      if (Math.abs(startY - endY) < 1.5 && totalInGap === 1) {
        points = [
          { x: startX, y: startY },
          { x: endX, y: endY },
        ];
      } else {
        const margin = 12;
        const span = Math.max(8, gapRight - gapLeft - margin * 2);
        const frac = totalInGap <= 1 ? 0.5 : (slot + 1) / (totalInGap + 1);
        const midX = gapLeft + margin + span * frac;
        points = [
          { x: startX, y: startY },
          { x: midX, y: startY },
          { x: midX, y: endY },
          { x: endX, y: endY },
        ];
      }
    } else if (isBothMain) {
      // Non-adjacent main stages: route cleanly through interval-packed upper (forward) or lower (reverse) corridor
      const forward = tIdx > fIdx;
      if (forward) {
        const track = topTracks.trackById.get(conn.id) ?? 0;
        const channelY = mainTopY - TOP_CLEARANCE - track * TOP_TRACK_STEP;
        const startX = nextStageXSlot(fromStage, stagePortCountTop);
        const endX = nextStageXSlot(toStage, stagePortCountTop);
        points = [
          { x: startX, y: fromStage.rect.y },
          { x: startX, y: channelY },
          { x: endX, y: channelY },
          { x: endX, y: toStage.rect.y },
        ];
      } else {
        const track = revTracks.trackById.get(conn.id) ?? 0;
        const channelY = mainMaxY + BOTTOM_CLEARANCE + track * BOTTOM_TRACK_STEP;
        const startX = nextStageXSlot(fromStage, stagePortCountBottom);
        const endX = nextStageXSlot(toStage, stagePortCountBottom);
        points = [
          { x: startX, y: fromStage.rect.y + fromStage.rect.height },
          { x: startX, y: channelY },
          { x: endX, y: channelY },
          { x: endX, y: toStage.rect.y + toStage.rect.height },
        ];
      }
    } else if (fromStage.lane === 'sideband' && toStage.lane === 'sideband') {
      // Sideband-to-sideband connection: route cleanly in gap between sideband cards
      const leftToRight = toStage.rect.x >= fromStage.rect.x;
      const startX = leftToRight
        ? fromStage.rect.x + fromStage.rect.width
        : fromStage.rect.x;
      const endX = leftToRight
        ? toStage.rect.x
        : toStage.rect.x + toStage.rect.width;
      const startY = fromStage.rect.y + fromStage.rect.height * 0.5;
      const endY = toStage.rect.y + toStage.rect.height * 0.5;
      const midX = (startX + endX) * 0.5;
      points = [
        { x: startX, y: startY },
        { x: midX, y: startY },
        { x: midX, y: endY },
        { x: endX, y: endY },
      ];
    } else {
      // Main <-> Sideband connection: route cleanly through interval-packed horizontal sideband busway
      const track = sbTracks.trackById.get(conn.id) ?? 0;
      const busY =
        (sidebandDividerY ?? mainMaxY + 24) +
        SIDEBAND_BUS_TOP_OFFSET +
        track * SIDEBAND_TRACK_STEP;

      const fromIsMain = fromStage.lane === 'main';
      const startX = fromIsMain
        ? nextStageXSlot(fromStage, stagePortCountBottom)
        : nextStageXSlot(fromStage, stagePortCountTop);
      const endX = fromIsMain
        ? nextStageXSlot(toStage, stagePortCountTop)
        : nextStageXSlot(toStage, stagePortCountBottom);

      const startY = fromIsMain
        ? fromStage.rect.y + fromStage.rect.height
        : fromStage.rect.y;
      const endY = fromIsMain
        ? toStage.rect.y
        : toStage.rect.y + toStage.rect.height;

      points = [
        { x: startX, y: startY },
        { x: startX, y: busY },
        { x: endX, y: busY },
        { x: endX, y: endY },
      ];
    }

    const labelWidth = Math.max(54, Math.min(204, conn.label.length * 6.6 + 18));
    const rawAnchor = pickBestLabelAnchor(points);
    const resolved = resolveCollisionFreeLabelRect(
      rawAnchor,
      labelWidth,
      LABEL_HEIGHT,
      stageRects,
      placedLabelRects,
      !isAdjacentMain,
    );
    placedLabelRects.push(resolved.rect);

    edges.push({
      id: conn.id,
      connection: conn,
      points,
      svgPath: buildRoundedPipelinePath(points, 8),
      labelPoint: resolved.point,
      labelWidth,
      labelHeight: LABEL_HEIGHT,
      labelRect: resolved.rect,
      fromStageId: conn.fromStageId,
      toStageId: conn.toStageId,
      fromNodeId: conn.fromNodeId,
      toNodeId: conn.toNodeId,
      isSideband,
      isAdjacentMain,
      stageSpan,
      isReverseFlow,
    });
  }

  return {
    orientation: 'horizontal',
    mainStages,
    sidebandStages,
    nandBay,
    stagesById,
    nodesById,
    edges,
    sidebandDividerY,
    sidebandCenterX,
    bounds: computeBounds(allStageLayouts, edges, nandBay),
  };
}

function layoutVerticalPipeline(
  graph: PipelineGraph,
  compactWidth: number,
  nandBayFolded = false,
  sidebandCollapsed = false,
): PipelineLayoutResult {
  const stageWidth = Math.max(MIN_COLLAPSED_STAGE_WIDTH, compactWidth);
  const startX = 16;
  let cursorY = 16;

  const mainStages: PipelineStageLayout[] = [];
  for (let i = 0; i < graph.mainStages.length; i += 1) {
    const layout = layoutSingleStage(graph.mainStages[i], startX, cursorY, stageWidth);
    mainStages.push(layout);
    cursorY += layout.rect.height + VERTICAL_STAGE_GAP_Y;
  }

  let nandBay: PipelineNandBayLayout | null = null;
  if (graph.nandArray && mainStages.length > 0) {
    const hostStageLayout =
      mainStages.find((s) => s.id === graph.nandArray!.hostChassisRootId) ??
      mainStages[mainStages.length - 1];
    const nandH = nandBayFolded
      ? NAND_BAY_FOLDED_HEIGHT
      : Math.round(stageWidth * NAND_BAY_ASPECT_H_OVER_W) + NAND_BAY_HEADER_CHROME_H;
    const nandRect: PipelineRect = {
      x: startX,
      y: cursorY,
      width: stageWidth,
      height: nandH,
    };
    const cx = startX + stageWidth * 0.5;
    const startY = hostStageLayout.rect.y + hostStageLayout.rect.height;
    const endY = nandRect.y;
    const connectorPoints: PipelinePoint[] = [
      { x: cx, y: startY },
      { x: cx, y: endY },
    ];
    nandBay = {
      nand: graph.nandArray,
      hostStageId: hostStageLayout.id,
      rect: nandRect,
      connectorPoints,
      connectorPath: buildRoundedPipelinePath(connectorPoints, 6),
      connectorLabel: deriveNandConnectorLabel(graph.nandArray),
      connectorLabelPoint: { x: cx, y: (startY + endY) * 0.5 },
      busId: graph.nandArray.busFromController?.id ?? null,
    };
    cursorY += nandH + VERTICAL_STAGE_GAP_Y;
  }

  let sidebandDividerY: number | null = null;
  const sidebandStages: PipelineStageLayout[] = [];

  if (graph.sidebandStages.length > 0) {
    sidebandDividerY = cursorY - VERTICAL_STAGE_GAP_Y * 0.5 + 8;
    if (!sidebandCollapsed) {
      cursorY += 20;
      for (let i = 0; i < graph.sidebandStages.length; i += 1) {
        const layout = layoutSingleStage(
          graph.sidebandStages[i],
          startX,
          cursorY,
          stageWidth,
        );
        sidebandStages.push(layout);
        cursorY += layout.rect.height + VERTICAL_STAGE_GAP_Y;
      }
    }
  }

  const allStageLayouts = [...mainStages, ...sidebandStages];
  const stagesById: Record<string, PipelineStageLayout> = {};
  const nodesById: Record<string, PipelineNodeLayout> = {};
  const verticalIndexById = new Map<string, number>();

  allStageLayouts.forEach((s, idx) => {
    stagesById[s.id] = s;
    verticalIndexById.set(s.id, idx);
    for (const n of s.nodes) {
      nodesById[n.id] = n;
    }
  });

  const stageRects = allStageLayouts.map((s) => s.rect);
  const placedLabelRects: PipelineRect[] = [];
  const edges: PipelineEdgeLayout[] = [];
  let skipGutterIdx = 0;

  for (const conn of graph.connections) {
    const fromStage = stagesById[conn.fromStageId];
    const toStage = stagesById[conn.toStageId];
    if (!fromStage || !toStage) continue;

    const fIdx = verticalIndexById.get(conn.fromStageId) ?? 0;
    const tIdx = verticalIndexById.get(conn.toStageId) ?? 0;
    const isSideband = fromStage.lane === 'sideband' || toStage.lane === 'sideband';
    const isReverseFlow = tIdx < fIdx;

    let points: PipelinePoint[];
    if (Math.abs(tIdx - fIdx) === 1 && !isReverseFlow) {
      const cx = startX + stageWidth * 0.5;
      points = [
        { x: cx, y: fromStage.rect.y + fromStage.rect.height },
        { x: cx, y: toStage.rect.y },
      ];
    } else {
      // Compact vertical right-rail bypass channel (kept tight so mobile stays slim)
      const railX = startX + stageWidth + 10 + (skipGutterIdx % 3) * 8;
      skipGutterIdx += 1;
      const startY = fromStage.rect.y + fromStage.rect.height * 0.5;
      const endY = toStage.rect.y + toStage.rect.height * 0.5;
      points = [
        { x: startX + stageWidth, y: startY },
        { x: railX, y: startY },
        { x: railX, y: endY },
        { x: startX + stageWidth, y: endY },
      ];
    }

    const labelWidth = Math.max(54, Math.min(164, conn.label.length * 6.5 + 16));
    const rawAnchor = pickBestLabelAnchor(points);
    const resolved = resolveCollisionFreeLabelRect(
      rawAnchor,
      labelWidth,
      LABEL_HEIGHT,
      stageRects,
      placedLabelRects,
      false,
    );
    placedLabelRects.push(resolved.rect);

    const stageSpan = Math.abs(tIdx - fIdx);
    const isAdjacentMain = !isSideband && stageSpan === 1;

    edges.push({
      id: conn.id,
      connection: conn,
      points,
      svgPath: buildRoundedPipelinePath(points, 6),
      labelPoint: resolved.point,
      labelWidth,
      labelHeight: LABEL_HEIGHT,
      labelRect: resolved.rect,
      fromStageId: conn.fromStageId,
      toStageId: conn.toStageId,
      fromNodeId: conn.fromNodeId,
      toNodeId: conn.toNodeId,
      isSideband,
      isAdjacentMain,
      stageSpan,
      isReverseFlow,
    });
  }

  return {
    orientation: 'vertical',
    mainStages,
    sidebandStages,
    nandBay,
    stagesById,
    nodesById,
    edges,
    sidebandDividerY,
    sidebandCenterX: startX + stageWidth * 0.5,
    bounds: computeBounds(allStageLayouts, edges, nandBay),
  };
}

/**
 * Deterministic, synchronous 2D orthographic layout engine for `PipelineGraph`.
 * Produces non-overlapping stage columns, compact sideband summary cards,
 * 2-column expanded grids (>6 blocks), interval-packed routing corridors, and
 * collision-free spotlight connector labels.
 */
export function computeStackPipelineLayout(
  graph: PipelineGraph,
  options: ComputeStackPipelineLayoutOptions = {},
): PipelineLayoutResult {
  const orientation = options.orientation ?? 'horizontal';
  const nandBayFolded = options.nandBayFolded ?? false;
  const sidebandCollapsed = options.sidebandCollapsed ?? false;
  if (orientation === 'vertical') {
    return layoutVerticalPipeline(
      graph,
      options.compactWidth ?? DEFAULT_COMPACT_WIDTH,
      nandBayFolded,
      sidebandCollapsed,
    );
  }

  const collapsedWidth = Math.max(
    MIN_COLLAPSED_STAGE_WIDTH,
    options.collapsedStageWidth ?? DEFAULT_COLLAPSED_WIDTH,
  );
  const expandedWidth = Math.max(
    MIN_EXPANDED_STAGE_WIDTH,
    options.expandedStageWidth ?? DEFAULT_EXPANDED_WIDTH,
  );
  const expandedGridWidth = Math.max(
    EXPANDED_GRID_STAGE_WIDTH,
    options.expandedGridStageWidth ?? EXPANDED_GRID_STAGE_WIDTH,
  );
  const stageGapX = Math.max(40, options.stageGapX ?? DEFAULT_STAGE_GAP_X);

  return layoutHorizontalPipeline(
    graph,
    collapsedWidth,
    expandedWidth,
    expandedGridWidth,
    stageGapX,
    nandBayFolded,
    sidebandCollapsed,
  );
}
