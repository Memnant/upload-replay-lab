# R09 | A new submission with exactly the same photos

Expected action: CREATE. A second intention gets a new submission key even when the two wire bodies are identical. This product allows identical albums. A content-only index would incorrectly return the earlier album. A separate business uniqueness rule could still limit creation.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-18 / "Showcase" / front.txt="A", side.txt="BC"
Wire body changed: no.
Failed shortcuts: Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R09.
