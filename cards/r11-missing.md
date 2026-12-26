# R11 | A missing trailing photo

Expected action: CONFLICT. Reading just the first repeated value makes the retry look complete. Count all parts before comparing the lists. An album with a single photo is valid here, but it differs from the two photos already saved.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A"
Wire body changed: yes.
Failed shortcuts: First photo, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R11.
