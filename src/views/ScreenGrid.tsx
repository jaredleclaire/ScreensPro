import { Fragment } from 'react';
import { formatAspect, KIND_LABEL } from '../core/screen';
import type { Unit } from '../core/units';
import { fmtInt, fmtPercent, fmtRes, fmtSize, type Row, type Section, type SortKey } from './rows';

interface Props {
  sections: Section[];
  unit: Unit;
  selectedId: string | null;
  onSelect: (id: string) => void;
  sortKey: SortKey | null;
  sortDir: 1 | -1;
  onSort: (key: SortKey) => void;
}

const COLUMNS: { key: SortKey; label: string; numeric?: boolean; title?: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'kind', label: 'Type' },
  { key: 'native', label: 'Native', numeric: true, title: 'Native resolution in pixels' },
  { key: 'aspect', label: 'Aspect', numeric: true },
  { key: 'size', label: 'Size', numeric: true, title: 'Physical width × height' },
  { key: 'pitch', label: 'Pitch', numeric: true, title: 'Pixel pitch in millimeters' },
  { key: 'ppi', label: 'PPI', numeric: true, title: 'Native pixels per inch' },
  { key: 'design', label: 'Design', numeric: true, title: "Design resolution from the screen's scaling" },
  { key: 'factor', label: 'Scale', numeric: true, title: 'Design width as a share of native width' },
  { key: 'pixels', label: 'Pixels', numeric: true, title: 'Total native pixels' },
];

export function ScreenGrid({ sections, unit, selectedId, onSelect, sortKey, sortDir, onSort }: Props) {
  return (
    <div className="grid-wrap">
      <table className="grid">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                className={c.numeric ? 'num' : undefined}
                title={c.title}
                aria-sort={sortKey === c.key ? (sortDir === 1 ? 'ascending' : 'descending') : undefined}
              >
                <button type="button" onClick={() => onSort(c.key)}>
                  {c.label}
                  <span className="sort-mark">{sortKey === c.key ? (sortDir === 1 ? '▲' : '▼') : ''}</span>
                </button>
              </th>
            ))}
            <th>Tags</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((section) => (
            <Fragment key={section.key}>
              {section.label !== null && (
                <tr className="section-row">
                  <td colSpan={COLUMNS.length + 1}>
                    {section.label} <span className="muted">{section.rows.length}</span>
                  </td>
                </tr>
              )}
              {section.rows.map((row) => (
                <GridRow key={row.screen.id} row={row} unit={unit} selected={row.screen.id === selectedId} onSelect={onSelect} />
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GridRow({ row, unit, selected, onSelect }: { row: Row; unit: Unit; selected: boolean; onSelect: (id: string) => void }) {
  const s = row.screen;
  return (
    <tr
      className={selected ? 'selected' : undefined}
      tabIndex={0}
      aria-selected={selected}
      onClick={() => onSelect(s.id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(s.id)}
    >
      <td className="name-cell">
        <span className="swatch" style={{ background: s.color }} />
        {s.name || <span className="muted">Unnamed</span>}
        {row.issues.length > 0 && (
          <span className="warn" title={row.issues.join('\n')}>
            ⚠
          </span>
        )}
      </td>
      <td>{KIND_LABEL[s.kind]}</td>
      <td className="num">{fmtRes(row.native)}</td>
      <td className="num">{formatAspect(row.native)}</td>
      <td className="num">{fmtSize(row.mm, unit)}</td>
      <td className="num">{row.pitch.toFixed(2)}</td>
      <td className="num">{row.ppi.toFixed(1)}</td>
      <td className="num">{fmtRes(row.design)}</td>
      <td className="num">{fmtPercent(row.factor)}</td>
      <td className="num">{fmtInt(row.pixels)}</td>
      <td>
        {s.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </td>
    </tr>
  );
}
