# R04 | Silent replacement under the same name and size

Expected action: CONFLICT. Only the final byte of the second attachment changed. A filename and length check misses it. So does inspecting only the first photo. Compare the bytes of every file, or compute a server-side digest per part while staging its contents.

Test contract: album creation after a successful first write. Each submission key belongs to one authenticated owner. Filenames are cosmetic. Captions and ordered photo bytes, including repeated values, are meaningful.

Saved: north / create-17 / "Showcase" / front.txt="A", side.txt="BC"
Next: north / create-17 / "Showcase" / front.txt="A", side.txt="BD"
Wire body changed: yes.
Failed shortcuts: Name and size, First photo, Key alone, Ignore key.
Reproduce: node scripts/experiment.mjs --check, then inspect results/observations.json for R04.
