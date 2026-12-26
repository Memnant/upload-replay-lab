# R05 | Reordered photos change the album cover

Expected action: CONFLICT. The first photo is the cover. Sorting the file records hides an observable edit. Read all values for the repeated field in arrival order and test that the first slot remains first. Unordered attachments would need a different rule.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / side.txt="BC", front.txt="A"
Wire body changed: yes.
Failed shortcuts: Sorted list, Distinct set, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R05.
