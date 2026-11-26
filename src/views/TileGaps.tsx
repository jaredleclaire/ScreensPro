import { removedRects } from '../core/screen';
import type { Rect } from '../core/design';
import type { Screen } from '../core/types';

interface Props {
  screen: Screen;
  /** Where the screen sits in the drawing. */
  rect: Rect;
  /** True when the screen is turned 90 degrees clockwise in that rectangle. */
  rotated?: boolean;
  /** Color of whatever is behind the screen, which shows through the gaps. */
  fill: string;
}

/**
 * The removed tiles of a screen in a raster drawing, painted over its rectangle in the
 * background color with a dashed edge. Styled inline so the rules that restyle a selected
 * or flagged screen's rectangle leave the gaps alone.
 */
export function TileGaps({ screen, rect, rotated = false, fill }: Props) {
  const gaps = removedRects(screen, rect, rotated);
  if (!gaps.length) return null;
  return (
    <g pointerEvents="none">
      {gaps.map((g) => (
        <rect
          key={`${g.x},${g.y}`}
          x={g.x}
          y={g.y}
          width={g.width}
          height={g.height}
          vectorEffect="non-scaling-stroke"
          style={{ fill, fillOpacity: 1, stroke: screen.color, strokeOpacity: 0.6, strokeWidth: 1, strokeDasharray: '3 2' }}
        />
      ))}
    </g>
  );
}
