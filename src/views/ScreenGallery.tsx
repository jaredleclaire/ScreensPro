import { formatAspect, KIND_LABEL, removedTiles } from '../core/screen';
import type { Unit } from '../core/units';
import { fmtRes, fmtSize, type Row, type Section } from './rows';

interface Props {
  sections: Section[];
  unit: Unit;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const BOX_W = 224;
const BOX_H = 112;

/** Cards with every screen drawn at the same physical scale, so relative sizes read at a glance. */
export function ScreenGallery({ sections, unit, selectedId, onSelect }: Props) {
  const rows = sections.flatMap((s) => s.rows);
  const maxW = Math.max(1, ...rows.map((r) => r.mm.width));
  const maxH = Math.max(1, ...rows.map((r) => r.mm.height));
  const pxPerMm = Math.min(BOX_W / maxW, BOX_H / maxH);

  return (
    <div className="gallery-wrap">
      {sections.map((section) => (
        <section key={section.key}>
          {section.label !== null && (
            <h3 className="gallery-heading">
              {section.label} <span className="muted">{section.rows.length}</span>
            </h3>
          )}
          <div className="gallery">
            {section.rows.map((row) => (
              <Card key={row.screen.id} row={row} unit={unit} pxPerMm={pxPerMm} selected={row.screen.id === selectedId} onSelect={onSelect} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Card({ row, unit, pxPerMm, selected, onSelect }: { row: Row; unit: Unit; pxPerMm: number; selected: boolean; onSelect: (id: string) => void }) {
  const s = row.screen;
  const w = Math.max(3, row.mm.width * pxPerMm);
  const h = Math.max(3, row.mm.height * pxPerMm);
  const x = (BOX_W - w) / 2;
  const y = (BOX_H - h) / 2;

  // Tile seams, only when they are far enough apart to read.
  const seams: string[] = [];
  if (s.kind === 'led' && w / s.cols >= 4 && h / s.rows >= 4) {
    for (let c = 1; c < s.cols; c++) seams.push(`M${x + (w * c) / s.cols} ${y}v${h}`);
    for (let r = 1; r < s.rows; r++) seams.push(`M${x} ${y + (h * r) / s.rows}h${w}`);
  }

  return (
    <button type="button" className={`card${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={() => onSelect(s.id)}>
      <svg viewBox={`0 0 ${BOX_W} ${BOX_H}`} className="card-art" role="img" aria-label={`${s.name}, ${fmtSize(row.mm, unit)}`}>
        <rect x={x} y={y} width={w} height={h} fill={s.color} fillOpacity={0.28} stroke={s.color} strokeWidth={1.5} />
        {seams.length > 0 && <path d={seams.join('')} stroke={s.color} strokeOpacity={0.45} strokeWidth={0.5} fill="none" />}
        {s.kind === 'led' &&
          removedTiles(s).map((t) => (
            <rect key={`${t.col},${t.row}`} className="card-gap" x={x + (w * t.col) / s.cols} y={y + (h * t.row) / s.rows} width={w / s.cols} height={h / s.rows} />
          ))}
      </svg>
      <span className="card-title">
        {s.name || 'Unnamed'}
        {row.issues.length > 0 && (
          <span className="warn" title={row.issues.join('\n')}>
            ⚠
          </span>
        )}
      </span>
      <span className="card-line">
        {KIND_LABEL[s.kind]} · {fmtRes(row.native)} · {formatAspect(row.native)}
      </span>
      <span className="card-line muted">
        {fmtSize(row.mm, unit)} · {row.ppi.toFixed(1)} PPI
      </span>
      <span className="card-line muted">Design {fmtRes(row.design)}</span>
    </button>
  );
}
