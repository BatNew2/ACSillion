import type { CSSProperties } from 'react';

interface Props {
  rows: string[];
  /** char -> fill colour; '.' and ' ' are transparent */
  palette: Record<string, string>;
  /** CSS length of one cell */
  cell: string;
  className?: string;
  style?: CSSProperties;
}

/** Renders an ASCII bitmap as crisp SVG rects (one rect per horizontal run). */
export default function PixelBitmap({ rows, palette, cell, className, style }: Props) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const rects: React.ReactElement[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ' || !palette[ch]) {
        x += 1;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={palette[ch]} />);
      x = end;
    }
  });
  return (
    <svg
      className={className}
      style={{ width: `calc(${cell} * ${w})`, height: `calc(${cell} * ${h})`, display: 'block', ...style }}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {rects}
    </svg>
  );
}
