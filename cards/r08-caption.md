# R08 | Caption changed while the photos stayed fixed

Expected action: CONFLICT. The visible caption changed. Comparing only file contents discards that edit. Define how text fields compare and include them with the file list. Here a caption is exact UTF-8 text, including spaces.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Workshop" / front.txt="A", side.txt="BC"
Wire body changed: yes.
Failed shortcuts: Photos only, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R08.
