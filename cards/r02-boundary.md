# R02 | A fresh multipart boundary on a retry

Expected action: REPLAY. Re-encoding the same fields can change the delimiter throughout the wire body. The individual parts still have identical bytes. Parse the form before comparing business input. A raw request digest needlessly rejects this retry.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Wire body changed: yes.
Failed shortcuts: Wire bytes.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R02.
