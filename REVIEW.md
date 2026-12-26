# Review one upload decision

An agent proposes a response after the first write completed. The caller knows which change occurred. The reviewer checks the supplied evidence against that case and the proposed response against the fixture contract. It does not execute a write.

If the case is unknown and you have both sets of synthetic fields, use [paired lookup](PAIR.md). A receipt with multiple hits is rejected by the single-answer reviewer.

## Try three independent mistakes

From the repository root, run `pnpm install --frozen-lockfile --ignore-scripts` once. Node.js 22.14 or later is required. These examples all ask about R06, where a second copy of an existing photo was added.

| Receipt | Proposal | Receipt verified | Correct card | Correct action | Exit |
| --- | --- | --- | --- | --- | ---: |
| R06 | conflict | yes | yes | yes | 0 |
| R05 | conflict | yes | no | yes | 2 |
| R06 | replay | yes | yes | no | 2 |
| R05 | replay | yes | no | no | 2 |

```sh
node scripts/review.mjs --case R06 --action conflict --receipt pack/receipts/R06.json
node scripts/review.mjs --case R06 --action conflict --receipt pack/receipts/R05.json
node scripts/review.mjs --case R06 --action replay --receipt pack/receipts/R06.json
node scripts/review.mjs --case R06 --action replay --receipt pack/receipts/R05.json
```

The second command reports `receiptVerified: true`, `matchesCase: false`, `matchesAction: true`, and `reasons: ["different-card"]`. Look at `evidence.text`. Its example puts the second photo first, which changes the cover. No photo was added. The equivalent return code from a different test can have a different explanation.

## Ask a new question

Use either an [ID or a slug](src/cases.mjs) with `--case`. The three possible actions are `create`, `replay` and `conflict`. Use exactly one of `--receipt` or `--query`.

```sh
node scripts/review.mjs --case multiplicity --action conflict --query "third copy added to album" --save example.json
node scripts/review.mjs --case R06 --action conflict --receipt example.json
node scripts/review.mjs --case R06 --action conflict --query "saturnviolet98353"
```

The first command runs a local MCP search with a one-hit limit. It exports a fresh caller-redacted receipt, runs the published CLI verifier and citation command and reads the returned object from the mounted pack. The second reviews the saved result. The third deliberately has no hit. The receipt still verifies, but `evidence` is `null` and the reason is `no-hit`.

A saved bundle **contains your question**. Use synthetic text. Without `--save`, scratch files are removed when the command finishes. An existing output is never overwritten. A completed review can save a receipt even for a rejected proposal, so someone else can reproduce the mismatch.

## Consume the JSON

- **0** means all checks agree for this fixture. Read `evidence.source`, `evidence.locator` and `evidence.text` for the full card read back from the pinned image. Check `evidence.receiptSpan` and `evidence.receiptCoversObject` to see how much of the original object the search covered. The CLI's verified citation appears under `citation`.
- **2** means a completed review with one or more reasons. Ask for a corrected decision or another card. A search match of `partial` alone is neither an approval nor a reason to reject.
- **1** means the review did not complete. A bad argument, missing dependency, unreadable bundle or occupied output path can all cause this. `receiptVerified` is `null`. Never infer approval from a failed command.

The command is scoped to this pack and its one-result or zero-result queries. It reads no external agent settings. The expected case comes from the caller. To identify a returned card the reviewer fetches its object from the pinned mount, checks the source label, and compares the complete text with a freshly generated fixture. The [binding check](src/proof.mjs) also checks the returned and allowed object IDs. The expected action comes from the scenario and is independently checked by replaying the multipart fixture.

## Reproduce the limits

```sh
pnpm test
pnpm test:local
node scripts/questions.mjs --print
```

The dependency-free tests cover all 432 combinations of 12 requested cases, 12 observed cards and 3 proposed actions in a decision table. They run without issuing any queries. The local integration tests separately exercise the 12 original receipts, live export, saved replay, absent evidence and process exit codes.

The [question set](test/questions.json) has one additional phrasing per case. Only the question goes into search. Every proposed action is deliberately the correct one to isolate the cost of weak evidence. The [recorded results](results/questions.json) keep every first hit, including the five misses.

| Intended | First hit | Why checking only the action fails or succeeds |
| --- | --- | --- |
| R02 delimiter | R08 caption | Different actions |
| R04 replacement | R12 mixed edit | Both say conflict |
| R09 new key | R06 extra copy | Different actions |
| R10 other owner | R09 new key | Both say create |
| R12 mixed edit | R02 delimiter | Different actions |

The 12 questions were written for this small fixture. They are not a general retrieval benchmark. A caller who supplies the wrong case can still get a consistent answer about that wrong case. The receipt makes a particular lookup reproducible. It does not establish the user's intent or prove that the contract suits another application.
