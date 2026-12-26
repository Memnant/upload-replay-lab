# R12 | A new delimiter and a real edit arrive together

Expected action: CONFLICT. Treat a new delimiter as an encoding detail, then continue checking the content. This mixed case catches a misguided fix that permits every re-encoded request without examining the last part.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A", side.txt="BE"
Wire body changed: yes.
Failed shortcuts: Name and size, First photo, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R12.
