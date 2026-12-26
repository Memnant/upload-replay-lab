# R07 | File boundaries disappear in concatenation

Expected action: CONFLICT. Both lists concatenate to ABC. The original split was A then BC. The new split is AB then C. The same flat byte string describes two different albums. Keep each file as a separate record, with its own length and digest.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="AB", side.txt="C"
Wire body changed: yes.
Failed shortcuts: Joined bytes, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R07.
