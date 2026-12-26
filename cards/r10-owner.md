# R10 | A different account reuses a submission key

Expected action: CREATE. The authenticated owner changed. Scope the lookup to the caller before comparing input or returning any previous resource. Use a trusted server-side identity. The owner in this fixture is test context outside the multipart body.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: south / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Wire body changed: no.
Failed shortcuts: Ignore owner.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R10.
