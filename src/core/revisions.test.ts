import { describe, expect, it } from 'vitest';
import { newDelivery } from './delivery';
import { addScreens, newDesignRaster } from './design';
import { parseProject, serializeProject } from './project';
import { demoScreens } from './testProject';
import { diffSnapshots, FIRST_ISSUE, issueRevision, nextRevisionLabel, pendingChanges, revisionStatus, sheetSnapshot } from './revisions';
import { newSpecSheet } from './spec';
import type { Project, SpecRevision, SpecSheet } from './types';

function project() {
  const p = demoScreens();
  p.designRasters.push(addScreens(newDesignRaster('Main', p.settings), p.screens, p.screens.map((s) => s.id), 0));
  p.deliveries.push(newDelivery('Full', p.designRasters[0].id));
  p.specSheets.push(newSpecSheet('Content spec', [p.deliveries[0].id]));
  return p;
}

const text = (sheet: SpecSheet, title: string) => {
  const b = sheet.blocks.find((x) => x.title === title)!;
  if (b.kind !== 'text') throw new Error('expected a text section');
  return b;
};

/** Issue the project's sheet in place and return it. */
function issue(p: Project, date = '1 Jan 2027') {
  p.specSheets[0] = issueRevision(p, p.specSheets[0], date);
  return p.specSheets[0];
}

describe('spec sheet revisions', () => {
  it('labels revisions Rev A, Rev B and on past Z', () => {
    const rev = (label: string) => ({ label }) as SpecRevision;
    expect(nextRevisionLabel([])).toBe('Rev A');
    expect(nextRevisionLabel([rev('Rev A')])).toBe('Rev B');
    expect(nextRevisionLabel(Array.from({ length: 26 }, () => rev('x')))).toBe('Rev AA');
    // A label the author already used is skipped.
    expect(nextRevisionLabel([rev('Rev B')])).toBe('Rev C');
  });

  it('has nothing pending until a revision is issued, then nothing until something changes', () => {
    const p = project();
    expect(pendingChanges(p, p.specSheets[0])).toBeNull();
    const sheet = issue(p);
    expect(sheet.revisions).toMatchObject([{ label: 'Rev A', date: '1 Jan 2027', changes: [FIRST_ISSUE] }]);
    expect(pendingChanges(p, sheet)).toEqual([]);
  });

  it('drafts the next change list from what was edited', () => {
    const p = project();
    text(p.specSheets[0], 'Video Format').fields[0].value = 'HAP Q';
    issue(p);
    const sheet = p.specSheets[0];
    const format = text(sheet, 'Video Format');
    format.fields[0].value = 'NotchLC';
    format.fields[2].value = '59.94 fps';
    format.body += ' Loop cleanly.';
    text(sheet, 'Notes').body = 'Bring spares.';
    sheet.title = 'Content spec v2';
    expect(pendingChanges(p, sheet)).toEqual([
      'Document › Title: Content spec → Content spec v2',
      'Video Format › Codec: HAP Q → NotchLC',
      'Video Format › Frame Rate: added, 59.94 fps',
      'Video Format: text edited',
      'Notes: added',
    ]);
    const next = issue(p, '2 Jan 2027');
    expect(next.revisions.map((r) => r.label)).toEqual(['Rev A', 'Rev B']);
    expect(next.revisions[1].changes).toHaveLength(5);
    expect(pendingChanges(p, next)).toEqual([]);
  });

  it('reports screen changes and sums up the screens they push along', () => {
    const p = project();
    issue(p);
    const wall = p.screens[0];
    if (wall.kind !== 'led') throw new Error('expected an LED wall');
    const before = sheetSnapshot(p, p.specSheets[0]).find((i) => i.key === `screen:${wall.id}`)!;
    wall.name = 'Main wall';
    wall.cols += 2;
    const changes = pendingChanges(p, p.specSheets[0])!;
    const native = before.fields.find((f) => f.label === 'Native resolution')!.value;
    expect(changes).toContain(`Screen Main wall › Name: ${before.fields[0].value} → Main wall`);
    expect(changes.some((c) => c.startsWith(`Screen Main wall › Native resolution: ${native} → `))).toBe(true);
    expect(changes.some((c) => c.startsWith('Design raster Main › Main wall › Size: '))).toBe(true);
    expect(changes.some((c) => c.startsWith('Delivery Full › Main wall › Size: '))).toBe(true);
  });

  it('sums up screens that only moved once there are several in one raster', () => {
    const at = (n: number, x: number, size = '10 × 10 px') => ({ key: `design:r:${n}`, where: `Design raster Main › S${n}`, group: 'Design raster Main', fields: [{ label: 'Position', value: `${x}, 0` }, { label: 'Size', value: size }] });
    const before = [at(1, 0), at(2, 10), at(3, 20), at(4, 30)];
    expect(diffSnapshots(before, [at(1, 0), at(2, 12), at(3, 22), at(4, 30)])).toEqual(['Design raster Main › S2 › Position: 10, 0 → 12, 0', 'Design raster Main › S3 › Position: 20, 0 → 22, 0']);
    // The screen that was resized keeps its own lines; the three it pushed along share one.
    expect(diffSnapshots(before, [at(1, 5, '12 × 10 px'), at(2, 12), at(3, 22), at(4, 32)])).toEqual([
      'Design raster Main › S1 › Position: 0, 0 → 5, 0',
      'Design raster Main › S1 › Size: 10 × 10 px → 12 × 10 px',
      'Design raster Main: 3 screens moved',
    ]);
  });

  it('does not treat a change of display unit as a change', () => {
    const p = project();
    issue(p);
    p.settings.displayUnit = p.settings.displayUnit === 'ft' ? 'm' : 'ft';
    expect(pendingChanges(p, p.specSheets[0])).toEqual([]);
  });

  it('lists an added or removed delivery once, without its screens', () => {
    const p = project();
    issue(p);
    p.deliveries.push(newDelivery('Side', p.designRasters[0].id));
    p.specSheets[0].deliveryIds.push(p.deliveries[1].id);
    expect(pendingChanges(p, p.specSheets[0])).toEqual(['Document › Deliveries covered: Full → Full, Side', 'Delivery Side: added']);
    const withBoth = sheetSnapshot(p, p.specSheets[0]);
    p.specSheets[0].deliveryIds.pop();
    expect(diffSnapshots(withBoth, sheetSnapshot(p, p.specSheets[0]))).toEqual(['Document › Deliveries covered: Full, Side → Full', 'Delivery Side: removed']);
  });

  it('lists a screen taken out of a delivery', () => {
    const p = project();
    issue(p);
    const gone = p.screens[1];
    p.deliveries[0].screenIds = p.screens.filter((s) => s !== gone).map((s) => s.id);
    const changes = pendingChanges(p, p.specSheets[0])!;
    expect(changes).toContain(`Delivery Full › ${gone.name}: removed`);
  });

  it('says where the sheet stands: not issued, issued, or a draft of the next revision', () => {
    const p = project();
    expect(revisionStatus(p, p.specSheets[0])).toBeNull();
    issue(p);
    expect(revisionStatus(p, p.specSheets[0])).toEqual({ name: 'Rev A', detail: 'Issued 1 Jan 2027', draft: false, pending: [] });
    text(p.specSheets[0], 'Notes').body = 'Bring spares.';
    expect(revisionStatus(p, p.specSheets[0])).toEqual({ name: 'Rev B draft', detail: '1 change since Rev A, not yet issued', draft: true, pending: ['Notes: added'] });
  });

  it('saves revisions with the project', () => {
    const p = project();
    issue(p);
    text(p.specSheets[0], 'Notes').body = 'Bring spares.';
    const loaded = parseProject(serializeProject(p));
    expect(loaded.specSheets[0].revisions).toEqual(p.specSheets[0].revisions);
    expect(pendingChanges(loaded, loaded.specSheets[0])).toEqual(['Notes: added']);
  });
});
