export interface VirtualWindowInput {
  rowHeights: number[];
  scrollTop: number;
  viewportHeight: number;
  overscan?: number;
}

export interface VirtualWindowResult {
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
  totalHeight: number;
  offsets: number[];
}

/**
 * Computes the visible row index range and spacer heights for variable-height
 * row virtualization inside a scrollable container.
 */
export function computeVirtualWindow({
  rowHeights,
  scrollTop,
  viewportHeight,
  overscan = 6,
}: VirtualWindowInput): VirtualWindowResult {
  const count = rowHeights.length;
  if (count === 0) {
    return {
      startIndex: 0,
      endIndex: -1,
      topSpacerPx: 0,
      bottomSpacerPx: 0,
      totalHeight: 0,
      offsets: [0],
    };
  }

  const offsets = new Array<number>(count + 1);
  offsets[0] = 0;
  for (let i = 0; i < count; i++) {
    const h = Number.isFinite(rowHeights[i]) && rowHeights[i] > 0 ? rowHeights[i] : 1;
    offsets[i + 1] = offsets[i] + h;
  }

  const totalHeight = offsets[count];
  const effectiveViewport =
    Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 600;
  const maxScrollTop = Math.max(0, totalHeight - effectiveViewport);
  const clampedScrollTop = Math.max(0, Math.min(scrollTop, maxScrollTop));
  const visibleBottom = clampedScrollTop + effectiveViewport;

  // Binary search for first index i where offsets[i + 1] > clampedScrollTop
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (offsets[mid + 1] > clampedScrollTop) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  const rawStart = lo;

  // Binary search for last index j where offsets[j] < visibleBottom
  lo = rawStart;
  hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (offsets[mid] < visibleBottom) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const rawEnd = lo;

  const safeOverscan = Math.max(0, Math.floor(overscan));
  const startIndex = Math.max(0, rawStart - safeOverscan);
  const endIndex = Math.min(count - 1, rawEnd + safeOverscan);

  const topSpacerPx = offsets[startIndex];
  const bottomSpacerPx = Math.max(0, totalHeight - offsets[endIndex + 1]);

  return {
    startIndex,
    endIndex,
    topSpacerPx,
    bottomSpacerPx,
    totalHeight,
    offsets,
  };
}
