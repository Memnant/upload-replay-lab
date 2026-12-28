# Upload Replay Lab

Can a client safely retry an album upload after losing the response? This local lab takes apart 12 pairs of multipart requests. It ships the parsed parts, an executable contract, and a small [Knolo](https://github.com/HiveForensics-AI/knolo-core) image with one evidence card and one portable query receipt for each case.

**Try R07.** Yesterday's files contained `A` and `BC`. Today's contain `AB` and `C`. In both cases, joining the bytes gives `ABC`. The split moved. A comparison that discards part boundaries replays the wrong album.

```sh
node scripts/replay.mjs R07
node --test test/compare.test.mjs
node scripts/experiment.mjs --check
```

Those commands use only Node.js 22.14+ built-ins. The lab builds a real request body and reads it with `Request.formData()`. No request leaves the process. The strings stand in for tiny binary attachments. No real photos or service accounts are needed.

## Find a card without a case label

The retry has a different delimiter. The first hit is a caption card. Can the client find the right evidence among eight verified results? Try the [paired lookup](PAIR.md) with a saved receipt.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node scripts/match.mjs --pair examples/delimiter.json --receipt results/delimiter.receipt.json
```

The [result](results/delimiter.selection.json) selects the sixth card, R02. Only the boundary changed. Both file slots still match. The selector compares patterns in synthetic parsed fields, then abstains if the lookup has no unique supporting example. No proposed action is needed.

**Review it offline.** Open [results/delimiter.html](results/delimiter.html) from the checkout in a browser. Expand rows 1 and 6 to compare the change, the recorded excerpt range and the lesson read at the pin. [Preview](results/delimiter.png) · [Generate a report from another saved receipt](PAIR.md#share-an-offline-report).

## Try a binary retry

What if one byte moves across the split between files while the runtime also picks a fresh delimiter? After installing the pinned tools, run `node scripts/native.mjs`. The [seven native FormData trials](NATIVE.md) use the same verified lookup. Two match a whole pattern, three have two separate analogies and two lack enough evidence. No upload is sent.

## Review a single answer

After installing the dependencies, try the same proposal with two different receipts. The second command intentionally exits 2.

```sh
node scripts/review.mjs --case R06 --action conflict --receipt pack/receipts/R06.json
node scripts/review.mjs --case R06 --action conflict --receipt pack/receipts/R05.json
```

Both receipts verify. Both cards call for a conflict. Only R06 explains the extra copy. The [review command](REVIEW.md) returns three independent checks, the actual evidence text and a Knolo citation. It can also search the pinned image, export a fresh receipt and review it in one local run.

A second run used [12 differently worded questions](results/questions.json) with the same pack. All 12 receipts verified. Seven first results were the intended card. Two of the five misses would pass an action-only check. Run `pnpm test:local` to repeat the experiment.

![Comparison of all 11 methods across 12 multipart pairs](results/cases.svg)

## What the experiment measures

The first write has already committed. An authenticated owner and a submission key identify an operation. Two owners can use the same key independently. A new pair permits creation. A repeated pair with the same caption and ordered file bytes replays the saved result. Changed input on that pair is a conflict. Filenames are cosmetic, duplicates matter, and the first photo is the cover. See the [declared expectations](src/cases.mjs) before reading the [implementations](src/compare.mjs).

| Probe                                                        | Shortcut                | Failure                                             |
| ------------------------------------------------------------ | ----------------------- | --------------------------------------------------- |
| [R02](cards/r02-boundary.md)                                 | Compare raw body bytes  | A new multipart boundary rejects a legitimate retry |
| [R04](cards/r04-replacement.md)                              | Compare names and sizes | One byte changed in the second file                 |
| [R05](cards/r05-cover.md) / [R06](cards/r06-multiplicity.md) | Sort or deduplicate     | A different cover or an extra copy disappears       |
| [R07](cards/r07-split.md)                                    | Concatenate bytes       | Two albums look identical                           |
| [R09](cards/r09-intent.md) / [R10](cards/r10-owner.md)       | Drop the key or owner   | One operation gets the other operation's result     |

[All 11 methods](results/observations.json) include a scoped manifest using a digest and length for each part. It matches the 12 expectations. In a [bounded grid](results/grid.json), four payloads in one to three slots cross five binary choices. A separate oracle compares the fixture strings directly. Across 2,688 follow-ups it agreed on 2,016 creates, 668 conflicts and four replays. These are synthetic counts. The experiment does not model concurrency, authorization enforcement, upload validation, or storage failure.

## Verify a receipt locally

Install the pinned tools with pnpm. After installation the checks are local. Portable export requires a filesystem that supports hard links.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec knolo receipt verify pack/receipts/R07.json --pack pack/files.v5
pnpm exec knolo receipt cite pack/receipts/R07.json --pack pack/files.v5
node scripts/pack.mjs
node scripts/verify.mjs
```

The [pin](pack/pin.json) covers the [image](pack/files.v5). Compare the output with [verify](pack/R07.verify.json) and [cite](pack/R07.cite.json).

| Field     | Value                                                                     |
| --------- | ------------------------------------------------------------------------- |
| sha256    | `618e97a98240c52c2b232278f07cd978b75d4af1317a51bfee183c3971d894f2`        |
| stateRoot | `sha256-7ac18e4875e4c28b7d8fa3e23166d0e7af4a921d7e129e7228fd3db680284405` |

The build follows the upstream [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md). It stages only the 12 generated files in a fresh temporary home. Skills, memory and transcript roots stay empty. `@knolo/box` 0.1.2 exports the files scope. The default build compares the bytes without overwriting the pack. To generate fresh receipts use `node scripts/pack.mjs --write` in a separate copy without a pack directory. Receipt IDs and timestamps will change.

The checks passed on Windows with Node.js 24.24.0 and Ubuntu under WSL with Node.js 22.14.0. Both runs rebuilt the same image bytes. Run `node scripts/figure.mjs` to check the figure against the data.

## Why a valid receipt can accompany a wrong answer

Verification checks the recorded lookup and its integrity. A human or agent can still attach the R05 receipt to R06. Both expect a conflict. One concerns order, the other multiplicity.

The verifier starts `@knolo/mcp` 0.2.4 over stdio, pins both roots, calls `knolo_search` for each fixed query and reads the first hit with `knolo_get`. It matches the full text to the named card. It also runs `@knolo/cli` 6.2.11 verify and cite on each original, caller-redacted bundle. Nine queries matched all terms. R06, R08 and R10 had partial matches, and returned the intended card first. The queries are curated to exercise these 12 fixtures. They offer no estimate of general retrieval accuracy.

Each row of the [12 by 12 matrix](pack/matrix.json) names an expected case, each column a verified receipt. The test compares the expected object's ID against the returned and allowed hits. All 12 intended pairs matched. All 132 other pairings were rejected, including 50 with the same expected action. This check depends on the supplied mapping from case to evidence. It cannot judge the truth of prose or discover the intended case on its own.

## Provenance

OpenAI Codex generated and tested the original synthetic fixtures, code, and text with authorization from Memnant, the human entrant. Public references include [RFC 7578](https://www.rfc-editor.org/rfc/rfc7578.html#section-5.2) and [FormData.getAll](https://developer.mozilla.org/en-US/docs/Web/API/FormData/getAll). The code, evidence cards, Knowledge Image, fixtures, and receipt examples are licensed under [Apache-2.0](LICENSE). No third-party documents are embedded.
