---
title: Sharing a Spec Sheet
description: Print to PDF, or export one self-contained HTML file.
---

A spec sheet can be printed (or saved as PDF) or exported as HTML.

## Print and PDF

Print from the browser and choose "Save as PDF" for a file. The 3D view prints as a still image of the default camera.

The current revision, its date and the page number appear in a page footer in browsers that support page margin boxes (Chrome and Edge 131 or later).

## HTML Export

The HTML export is a single file with its styles, the 3D viewer and the scene all inline. It loads nothing from the network, so it:

- opens offline
- needs no hosting
- can be dropped on any static host if a link is wanted

It is typically a few tens of kilobytes. A [set model](/docs/outputs/set-model/) is embedded in the export and adds its own size, plus roughly 100–300 KB for each screen whose test pattern is on it.

The revision appears in the export's title and file name. See [Revisions](/docs/concepts/revisions/).
