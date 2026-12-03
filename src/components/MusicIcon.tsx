import PixelBitmap from './PixelBitmap';

const NOTE_ON = [
  '..#####.',
  '..#####.',
  '..#...#.',
  '..#...#.',
  '..#...#.',
  '###..###',
  '###..###',
  '........',
];
const NOTE_OFF = [
  '..#####.',
  '..#####.',
  '..#...#.',
  '..#...#.',
  '..#...#.',
  '###..###',
  '###..###',
  '........',
];

/** A pixel music note; the muted state is shown with a slash drawn over it. */
export default function MusicIcon({ on }: { on: boolean }) {
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <PixelBitmap rows={on ? NOTE_ON : NOTE_OFF} palette={{ '#': 'currentColor' }} cell="3px" style={on ? undefined : { opacity: 0.55 }} />
      {!on && (
        <svg viewBox="0 0 8 8" aria-hidden="true" focusable="false" shapeRendering="crispEdges" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect key={i} x={i} y={7 - i} width="1" height="1" fill="currentColor" />
          ))}
        </svg>
      )}
    </span>
  );
}
