# A fresh boundary can hide a second change

A client serializes an album again after a timeout. The multipart delimiter changes automatically in the runtimes tested here. Meanwhile one byte has moved from the start of the second file to the end of the first. A comparison that removes the delimiter and flattens the files would miss that edit.

```text
                  a.bin       b.bin
Saved             00 FF     | 80 0D 0A FE
Retry             00 FF 80  |    0D 0A FE
Joined, either    00 FF 80 0D 0A FE
```

## Run locally

Use Node.js 22.14+ and pnpm from the repository root. The second and third commands run offline.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node scripts/native.mjs
node scripts/native.mjs --json
```

The [fixture](examples/native.mjs) builds real `FormData` with two synthetic blobs and a caption. It reads back a local `Request` with `formData()`. No HTTP request leaves the process. The generated delimiters stay in memory. If a runtime reuses a delimiter, the demonstration stops.

## What the ranks mean

The [saved receipt](results/delimiter.receipt.json) is held fixed. Its original question assumed identical files. Some of these pairs contradict that assumption. The experiment tests how much the **same** lookup can support when the input changes.

The [reader](src/review.mjs) verifies the receipt against the bundled image, runs the Knolo citation command, and reads all eight returned objects through the pinned MCP mount. The [comparison](src/relate.mjs) requires these verified hits and the full twelve-card pattern catalog. Call it inside `withEvidence` so its inputs have already been checked. A name like `move-cut` is for display only.

| Retry | Whole-pair pattern | Evidence from this lookup |
| --- | --- | --- |
| Same parts, new delimiter | [R02](cards/r02-boundary.md) | Rank 6 |
| Move the cut one byte | No single card | R02 at 6 and [R07](cards/r07-split.md) at 2 |
| Last byte changes from FE to FF | [R12](cards/r12-mixed.md) | Rank 3 |
| Append another copy of the second file | No single card | R02 at 6 and [R06](cards/r06-multiplicity.md) at 7 |
| Change the caption | No single card | R02 at 6 and [R08](cards/r08-caption.md) at 1 |
| Reverse the two files | No single card | Abstain. The order example R05 is missing from this lookup. |
| Change the caption and append a copy | No single card | Abstain. No card covers the remaining edits together. |

For `move-cut`, read the two references separately. Hold every field fixed and change just the delimiter to find R02. Hold the delimiter fixed and change the files to find R07. These are **two analogies**. Neither card describes the combined input. The original [single-card matcher](PAIR.md) still abstains on that combination.

For `replace-byte`, a text decoder would replace both invalid UTF-8 bytes with U+FFFD. Keeping each body as bytes exposes the edit. R12 already covers this entire pattern. If a lookup omits R12, the reader abstains even if R02 and R04 are both present.

## Check the evidence

Run `pnpm test` for the [byte checks and 256 subsets](test/native.test.mjs). Run `pnpm test:local` for the [CLI checks](test/native-local.test.mjs), including a genuine one-card receipt that cannot cover the changed split.

In JSON, `exact` means one structural pattern matched. It does not mean the data or decisions are identical. With two analogies, references are ordered by role, boundary first. To check a reference, subtract one from its rank and compare its object ID and half-open byte range with that entry of `receipt.returned`. These offsets locate evidence in a Knolo object. They do not refer to bytes in the uploaded files.

This synthetic comparison never returns a business action. The receipt attests to the earlier search. It cannot establish what a service actually stored or whether a retry is safe.
