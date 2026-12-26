# R03 | Renamed file with unchanged content

Expected action: REPLAY. The client renamed a file. This product never displays or stores the supplied filename, so the client name is irrelevant. For a document archive that shows original names, include that field in the contract and reverse this expectation.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / local-copy.txt="A", side.txt="BC"
Wire body changed: yes.
Failed shortcuts: Wire bytes, Name and size.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R03.
