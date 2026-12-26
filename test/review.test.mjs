import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cases } from '../src/cases.mjs';
import { decide, request } from '../src/review.mjs';

const intent = ['--case', 'R06', '--action', 'conflict'];
const query = ['--query', 'A copy was added'];

test('the caller selects a fixture by id or slug, separately from the input', () => {
  assert.equal(request([...intent, ...query]).case, 'R06');
  assert.equal(
    request(['--case', 'cover', '--action', 'conflict', '--receipt', 'R06.json']).case,
    'R05',
  );
  assert.equal(request([...intent, ...query, '--save', 'new.json']).save, 'new.json');
});

test('reject ambiguous, empty, unknown, oversized or unexpected arguments', () => {
  for (const args of [
    [...intent],
    [...query],
    [...intent, '--receipt', ''],
    [...intent, '--query', '  '],
    [...intent, ...query, '--receipt', 'other.json'],
    [...intent, ...query, '--case', 'R05'],
    [...intent, ...query, '--action', 'create'],
    [...intent, ...query, '--save', 'bundle.txt'],
    [...intent, '--receipt', 'old.json', '--save', 'new.json'],
    [...intent, '--query', 'é'.repeat(257)],
    [...intent, '--query', 'first\nsecond'],
    [...intent, ...query, '--other'],
    ['--case', 'R13', '--action', 'conflict', ...query],
    ['--case', 'R06', '--action', 'unknown', ...query],
  ])
    assert.throws(() => request(args));
});

test('case and action must independently agree across the whole decision table', () => {
  let total = 0;
  let accepted = 0;
  let rightCardWrongAction = 0;
  let wrongCardRightAction = 0;
  for (const target of cases) {
    for (const observed of cases) {
      for (const action of ['create', 'replay', 'conflict']) {
        const result = decide(target, action, observed.id);
        const same = target === observed;
        const correct = target.expected === action;
        total++;
        assert.equal(result.accepted, same && correct);
        assert.equal(result.matchesCase, same);
        assert.equal(result.matchesAction, correct);
        assert.equal(result.reasons.includes('different-card'), !same);
        assert.equal(result.reasons.includes('different-action'), !correct);
        if (result.accepted) accepted++;
        if (same && !correct) rightCardWrongAction++;
        if (!same && correct) wrongCardRightAction++;
      }
    }
  }
  assert.deepEqual([total, accepted, rightCardWrongAction, wrongCardRightAction], [432, 12, 24, 132]);
});

test('no result cannot support a decision, even with the expected action', () => {
  for (const fact of cases) {
    const result = decide(fact, fact.expected, null);
    assert.equal(result.accepted, false);
    assert.deepEqual(result.reasons, ['no-hit']);
  }
});
