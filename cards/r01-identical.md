# R01 | Exact duplicate after an acknowledgement timeout

Expected action: REPLAY. A lost response does not establish whether the first write committed. In this fixture it did. Return the saved album ID when the owner, key, caption and every ordered file agree. This is the positive control.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Wire body changed: no.
Failed shortcuts: none.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R01.
