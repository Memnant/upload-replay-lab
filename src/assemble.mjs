import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { readJSON, writeJSON } from './local.mjs';
import { records } from './experiment.mjs';
import { digest } from './compare.mjs';

export async function assemble(work) {
  const { local, call } = work;
  const { notes } = await records();
  const input = local('cards'),
    output = local('box'),
    exported = local('share');
  mkdirSync(input);
  mkdirSync(exported);
  for (const [name, text] of Object.entries(notes)) writeFileSync(join(input, name), text);
  const config = local('box.json');
  writeJSON(config, {
    output,
    grokHome: local('home'),
    agents: ['reader'],
    agentId: 'reader',
    scopes: {
      files: { roots: [input] },
      skills: { roots: [] },
      memory: { roots: [] },
      transcripts: { roots: [] },
    },
  });
  call('box', 'build', '--config', config);
  const pins = readJSON(join(output, 'pins.json'));
  assert.deepEqual(Object.keys(pins.scopes), ['files']);
  const { sha256, stateRoot } = pins.scopes.files;
  call(
    'box',
    'export',
    '--scope',
    'files',
    '--config',
    config,
    '--out',
    exported,
    '--license',
    'Apache-2.0',
  );
  copyFileSync(join(exported, 'files.v5'), local('files.v5'));
  copyFileSync(join(output, 'policy.json'), local('policy.json'));
  const bytes = readFileSync(local('files.v5'));
  assert.equal(digest(bytes), sha256);
  assert.ok(!bytes.includes(Buffer.from(work.dir)));
  for (const name of Object.keys(notes)) assert.ok(bytes.includes(Buffer.from(name)));
  call('cli', 'verify', local('files.v5'));
  return { sha256, stateRoot };
}
