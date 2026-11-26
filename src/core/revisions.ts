import { layoutDelivery } from './delivery';
import { newId } from './project';
import { KIND_LABEL, nativeRes, pitchMm, removedTiles, sizeMm } from './screen';
import { blockPrints, designSections, filledFields, screensInUse } from './spec';
import type { Project, SnapshotItem, SpecRevision, SpecSheet } from './types';
import { fmtSize } from './units';

/** Label of the prose in a text section. Its changes are reported without quoting the prose. */
const BODY = 'text';

const res = (s: { width: number; height: number }) => `${s.width} × ${s.height} px`;

/**
 * Everything the sheet states right now, as a flat list of items. Two snapshots are compared
 * to say what changed between revisions, so each item has a key that survives renames.
 * A child's key is its parent's key plus one more part.
 */
export function sheetSnapshot(project: Project, sheet: SpecSheet): SnapshotItem[] {
  const deliveries = sheet.deliveryIds.flatMap((id) => {
    const delivery = project.deliveries.find((d) => d.id === id);
    return delivery ? [{ delivery, layout: layoutDelivery(project, delivery) }] : [];
  });
  const items: SnapshotItem[] = [
    {
      key: 'sheet',
      where: 'Document',
      fields: [
        { label: 'Title', value: sheet.title },
        { label: 'Deliveries covered', value: deliveries.map((d) => d.delivery.name).join(', ') },
      ],
    },
  ];

  for (const b of sheet.blocks) {
    if (b.kind !== 'text' || !blockPrints(b)) continue;
    const seen = new Map<string, number>();
    const rows = filledFields(b.fields).map((f) => {
      const label = f.label.trim();
      const n = (seen.get(label) ?? 0) + 1;
      seen.set(label, n);
      return { label: n > 1 ? `${label} (${n})` : label, value: f.value.trim() };
    });
    items.push({
      key: `text:${b.id}`,
      where: b.title.trim() || 'Untitled section',
      fields: [{ label: 'Section title', value: b.title.trim() }, ...rows, ...(b.body.trim() ? [{ label: BODY, value: b.body.trim() }] : [])],
    });
  }

  const laidOut = deliveries.flatMap((d) => (d.layout ? [{ name: d.delivery.name, layout: d.layout }] : []));
  for (const { screen } of screensInUse(laidOut)) {
    const mm = sizeMm(screen);
    const gone = removedTiles(screen);
    items.push({
      key: `screen:${screen.id}`,
      where: `Screen ${screen.name}`,
      fields: [
        { label: 'Name', value: screen.name },
        { label: 'Type', value: KIND_LABEL[screen.kind] },
        { label: 'Native resolution', value: res(nativeRes(screen)) },
        // Compared in millimeters, so switching the display unit is not a change.
        { label: 'Physical size', value: fmtSize(mm, project.settings.displayUnit), same: `${mm.width.toFixed(1)}x${mm.height.toFixed(1)}` },
        { label: 'Pitch', value: `${pitchMm(screen).toFixed(2)} mm` },
        // Listed only when there are some, so sheets saved before tiles could be removed do not all report a change.
        ...(gone.length ? [{ label: 'Missing tiles', value: `${gone.length} (${gone.map((t) => `${t.col + 1},${t.row + 1}`).join(' · ')})` }] : []),
      ],
    });
  }

  for (const { raster, size, placed } of designSections(project, deliveries)) {
    const where = `Design raster ${raster.name}`;
    items.push({
      key: `design:${raster.id}`,
      where,
      fields: [
        { label: 'Name', value: raster.name },
        { label: 'Size', value: res(size) },
        { label: 'Pixel density', value: `${raster.density} px/${raster.unit}` },
      ],
    });
    for (const p of placed) {
      items.push({
        key: `design:${raster.id}:${p.id}`,
        where: `${where} › ${p.screen.name}`,
        group: where,
        fields: [
          { label: POSITION, value: `${p.x}, ${p.y}` },
          { label: 'Size', value: res(p) },
        ],
      });
    }
  }

  for (const { delivery, layout } of deliveries) {
    const where = `Delivery ${delivery.name}`;
    items.push({
      key: `delivery:${delivery.id}`,
      where,
      fields: [
        { label: 'Name', value: delivery.name },
        ...(layout ? [{ label: 'Delivery raster', value: res(layout.size) }] : []),
        { label: 'Padding', value: `${delivery.padding} px` },
      ],
    });
    for (const r of layout?.regions ?? []) {
      items.push({
        key: `delivery:${delivery.id}:${r.id}`,
        where: `${where} › ${r.screen.name}`,
        group: where,
        fields: [
          { label: POSITION, value: `${r.dst.x}, ${r.dst.y}` },
          { label: 'Size', value: res(r.dst) },
          { label: 'Rotation', value: r.rotated ? '90° clockwise' : 'none' },
          { label: 'Resolution', value: r.source === 'native' ? 'native' : 'design' },
        ],
      });
    }
  }
  return items;
}

const POSITION = 'Position';
/** From this many screens, moves within one raster are reported as a count instead of one by one. */
const MOVES_SUMMARIZED = 3;

const parentKey = (key: string) => key.slice(0, Math.max(0, key.lastIndexOf(':')));

/** Each changed field, as the text that follows the item's name: " › Codec: HAP Q → NotchLC". */
function fieldChanges(before: SnapshotItem, after: SnapshotItem): { label: string; line: string }[] {
  const old = new Map(before.fields.map((f) => [f.label, f]));
  const now = new Set(after.fields.map((f) => f.label));
  const out: { label: string; line: string }[] = [];
  for (const f of after.fields) {
    const was = old.get(f.label);
    if (was && (was.same ?? was.value) === (f.same ?? f.value)) continue;
    if (f.label === BODY) out.push({ label: f.label, line: was ? ': text edited' : ': text added' });
    else out.push({ label: f.label, line: was ? ` › ${f.label}: ${was.value} → ${f.value}` : ` › ${f.label}: added, ${f.value}` });
  }
  for (const f of before.fields) {
    if (!now.has(f.label)) out.push({ label: f.label, line: f.label === BODY ? ': text removed' : ` › ${f.label}: removed (was ${f.value})` });
  }
  return out;
}

/**
 * What changed between two snapshots, one line per change, in document order.
 * Children of an added or removed item are not listed separately, and a raster where
 * several screens only moved (usually because one of them changed) gets a single line.
 */
export function diffSnapshots(before: SnapshotItem[], after: SnapshotItem[]): string[] {
  const old = new Map(before.map((i) => [i.key, i]));
  const now = new Map(after.map((i) => [i.key, i]));
  const lines: (string | { group: string })[] = [];
  const moves = new Map<string, string[]>();

  for (const item of after) {
    const was = old.get(item.key);
    if (!was) {
      if (old.has(parentKey(item.key)) || !now.has(parentKey(item.key))) lines.push(`${item.where}: added`);
      continue;
    }
    const changes = fieldChanges(was, item);
    if (item.group && changes.length === 1 && changes[0].label === POSITION) {
      if (!moves.has(item.group)) {
        moves.set(item.group, []);
        lines.push({ group: item.group });
      }
      moves.get(item.group)!.push(item.where + changes[0].line);
      continue;
    }
    for (const c of changes) lines.push(item.where + c.line);
  }
  for (const item of before) {
    if (!now.has(item.key) && (now.has(parentKey(item.key)) || !old.has(parentKey(item.key)))) lines.push(`${item.where}: removed`);
  }

  return lines.flatMap((l) => {
    if (typeof l === 'string') return [l];
    const moved = moves.get(l.group)!;
    return moved.length >= MOVES_SUMMARIZED ? [`${l.group}: ${moved.length} screens moved`] : moved;
  });
}

/** Changes made since the latest revision was issued; null while nothing has been issued. */
export function pendingChanges(project: Project, sheet: SpecSheet): string[] | null {
  const last = sheet.revisions.at(-1);
  return last ? diffSnapshots(last.snapshot, sheetSnapshot(project, sheet)) : null;
}

/** Where the sheet stands against its revisions: what the header, export title and file name say. */
export interface RevisionStatus {
  /** "Rev B" as issued. Once something changes it is a draft of the next revision: "Rev C draft". */
  name: string;
  /** The rest of the header line: the issue date, or what the draft follows. */
  detail: string;
  draft: boolean;
  /** Changes not yet issued. */
  pending: string[];
}

/** Null until the sheet's first revision is issued. */
export function revisionStatus(project: Project, sheet: SpecSheet): RevisionStatus | null {
  const last = sheet.revisions.at(-1);
  if (!last) return null;
  const pending = pendingChanges(project, sheet) ?? [];
  const label = last.label.trim() || 'Unnamed revision';
  return pending.length
    ? { name: `${nextRevisionLabel(sheet.revisions)} draft`, detail: `${pending.length} ${pending.length === 1 ? 'change' : 'changes'} since ${label}, not yet issued`, draft: true, pending }
    : { name: label, detail: last.date.trim() && `Issued ${last.date.trim()}`, draft: false, pending };
}

const letters = (n: number): string => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));

/** Rev A, Rev B ... Rev Z, Rev AA, skipping any label already used. */
export function nextRevisionLabel(revisions: SpecRevision[]): string {
  const used = new Set(revisions.map((r) => r.label.trim()));
  for (let n = revisions.length; ; n++) {
    const label = `Rev ${letters(n)}`;
    if (!used.has(label)) return label;
  }
}

export const FIRST_ISSUE = 'First issue';

/**
 * Issue the sheet as it stands: record what changed since the last revision and keep
 * a snapshot to compare the next one against. The change list can be edited afterwards.
 */
export function issueRevision(project: Project, sheet: SpecSheet, date: string): SpecSheet {
  const revision: SpecRevision = {
    id: newId(),
    label: nextRevisionLabel(sheet.revisions),
    date,
    changes: pendingChanges(project, sheet) ?? [FIRST_ISSUE],
    snapshot: sheetSnapshot(project, sheet),
  };
  return { ...sheet, revisions: [...sheet.revisions, revision] };
}
