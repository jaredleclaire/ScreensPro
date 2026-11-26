/**
 * Locus symbol for a screen's origin: a small target centered on the point
 * (x, y) of a raster view. `k` is the view scale, so the mark keeps a constant
 * size on screen.
 */
export function OriginMark({ x, y, k }: { x: number; y: number; k: number }) {
  const r = 3.5 / k;
  const arm = 7 / k;
  return (
    <g className="origin-mark">
      <circle cx={x} cy={y} r={r} vectorEffect="non-scaling-stroke" />
      <path d={`M${x - arm} ${y}H${x + arm}M${x} ${y - arm}V${y + arm}`} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

/** Coordinates as shown beside an origin mark. */
export const coordText = (x: number, y: number) => `(${x},${y})`;
