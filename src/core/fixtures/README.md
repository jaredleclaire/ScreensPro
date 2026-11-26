# Project file fixtures

Real project files, one per format version, kept so every later build is tested against them.

- When `FORMAT_VERSION` goes up, save a project from the new build here as `v<N>.screenspro.json`, filled in
  with whatever the new version adds. Keep the older files as they are: never edit or regenerate them.
- `compat.test.ts` loads every file here. The current version's file must load and save back unchanged.
  Older files are checked against a snapshot of how they load, so a change in how an old file is read
  shows up as a failing test. Update the snapshot only when that change is intended.
