---
title: Revisions
description: Issue Rev A, Rev B and so on, with the change list drafted from what was edited.
---

A spec sheet keeps its own revision history, so recipients can see what changed between the copy they have and the one you just sent.

## Issuing a Revision

Issue a revision (Rev A, Rev B, ...) from the **Revisions** panel of the sheet editor when you send the sheet out.

From then on the editor lists everything that has changed since:

- edited text rows
- screens resized or renamed
- screens added to or removed from a raster or delivery
- positions and sizes in the design and delivery rasters

Issuing the next revision records that list as its changes. You can then edit the list, one change per line.

![The Revisions panel of the sheet editor: Issue Rev C, and Rev B opened to show its label, date and change list.](../../../../assets/screenshots/spec-revisions.png)

## What Gets Printed

- The sheet's **Revisions** section prints every revision with its date and changes, newest first. It is left out until the first revision is issued.
- The current revision and its issue date appear in the sheet header, in the title of an HTML export and in the export's file name.
- Printed pages carry them in a footer with the page number, in browsers that support page margin boxes (Chrome and Edge 131 or later).

![The Revisions section of a printed spec sheet: Rev B with its three changes, and Rev A, the first issue.](../../../../assets/screenshots/spec-revisions-printed.png)

## Drafts

While there are changes that have not been issued, the header, export title and file name read as a draft of the next revision ("Rev C draft"), and the pending changes are listed at the top of the Revisions section.

## How Changes Are Found

Changes are found by comparing what the sheet states now with what it stated when the last revision was issued. That covers the screens, rasters and deliveries the sheet documents as well as its own text.

When one change moves three or more other screens in a raster, those moves are reported as a single line.

The 3D set model is not compared.
