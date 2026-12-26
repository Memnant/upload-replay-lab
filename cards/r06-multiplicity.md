# R06 | An extra copy of the same repeated field

Expected action: CONFLICT. The second file is deliberately used twice. A set would collapse the extra occurrence and falsely replay the old album. Preserve the count even if another product allows files in any order. A multiset is different from a set.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A", side.txt="BC", side.txt="BC"
Wire body changed: yes.
Failed shortcuts: First photo, Distinct set, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R06.
