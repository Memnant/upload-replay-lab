import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import {
  mkdtempSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import assert from 'node:assert/strict';

export const root = realpathSync.native(fileURLToPath(new URL('../', import.meta.url)));
export const readJSON = (f) => JSON.parse(readFileSync(f, 'utf8'));
export const writeJSON = (f, x) => writeFileSync(f, JSON.stringify(x, null, 2) + '\n');
export function sandbox() {
  // The Windows TEMP variable may contain an 8.3 alias. Match native realpath.
  const parent = realpathSync.native(tmpdir());
  const dir = realpathSync.native(mkdtempSync(path.join(parent, 'replay-lab-')));
  const local = (name) => path.join(dir, name);
  mkdirSync(local('home'));
  const env = {
    HOME: local('home'),
    USERPROFILE: local('home'),
    GROK_HOME: local('home'),
    TMP: dir,
    TEMP: dir,
    TMPDIR: dir,
    LANG: 'en_US.UTF-8',
    TZ: 'UTC',
  };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const binaries = { cli: 'knolo', box: 'knolo-box', mcp: 'knolo-mcp' };
  function options(tool, ...args) {
    const entry = path.join(
      root,
      'node_modules',
      '@knolo',
      tool,
      'bin',
      binaries[tool] + '.mjs',
    );
    return [
      '--permission',
      '--allow-fs-read=' + path.join(root, 'node_modules'),
      '--allow-fs-read=' + path.join(root, 'package.json'),
      '--allow-fs-read=' + dir,
      '--allow-fs-write=' + dir,
      entry,
      ...args,
    ];
  }
  const proc = { cwd: dir, env, windowsHide: true };
  function call(tool, ...args) {
    const { status, error, stderr, stdout } = spawnSync(
      process.execPath,
      options(tool, ...args),
      { ...proc, encoding: 'utf8', timeout: 30000, maxBuffer: 2 ** 22 },
    );
    if (error) throw error;
    if (status !== 0)
      throw new Error(
        tool + ' ' + args.slice(0, 2).join(' ') + ' failed\n' + stderr + '\n' + stdout,
      );
    return stdout.trim();
  }
  async function server(config, fn) {
    const child = spawn(process.execPath, options('mcp', '--config', config), proc);
    let count = 0,
      err = '';
    const pending = new Map();
    const fail = (problem) => {
      for (const request of pending.values()) request.reject(problem);
      pending.clear();
    };
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (s) => {
      err = (err + s).slice(-2400);
    });
    child.on('error', fail);
    const closed = new Promise((resolve) =>
      child.once('close', (code) => {
        fail(new Error('MCP server closed. ' + code + ' ' + err));
        resolve(code);
      }),
    );
    child.stdin.on('error', fail);
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => {
      try {
        const data = JSON.parse(line);
        const slot = pending.get(data.id);
        if (!slot) return;
        pending.delete(data.id);
        if (data.error) slot.reject(new Error(JSON.stringify(data.error)));
        else slot.resolve(data.result);
      } catch (error) {
        fail(error);
      }
    });
    const send = (x) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...x }) + '\n');
    const rpc = async (method, params) => {
      const id = ++count;
      let timer;
      try {
        return await new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('MCP timeout. ' + err)), 20000);
          pending.set(id, { resolve, reject });
          send({ id, method, params });
        });
      } finally {
        clearTimeout(timer);
        pending.delete(id);
      }
    };
    try {
      const init = await rpc('initialize', {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'upload-replay-lab', version: '1.0.0' },
      });
      assert.equal(init.serverInfo.name, 'knolo');
      send({ method: 'notifications/initialized' });
      const catalog = await rpc('tools/list', {});
      assert.ok(catalog.tools.some((t) => t.name === 'knolo_search'));
      return await fn(async (name, args) => {
        const response = await rpc('tools/call', { name, arguments: args });
        if (response.isError) throw new Error(response.content[0].text);
        return response.structuredContent ?? JSON.parse(response.content[0].text);
      });
    } finally {
      child.stdin.end();
      const shutdown = setTimeout(() => child.kill(), 2500);
      await closed;
      clearTimeout(shutdown);
      lines.close();
    }
  }
  function clean() {
    if (
      path.dirname(dir) !== parent ||
      !/^replay-lab-[A-Za-z0-9]{6}$/.test(path.basename(dir)) ||
      realpathSync.native(dir) !== dir
    )
      throw new Error('Unexpected scratch path');
    rmSync(dir, { recursive: true, maxRetries: 3 });
  }
  return { dir, local, call, server, clean };
}

export function mount(work, pin) {
  const cfg = {
    agentId: 'reader',
    auditDir: work.local('audit'),
    maxExcerptBytes: 3072,
    mounts: [
      {
        id: 'uploads',
        path: work.local('files.v5'),
        policyPath: work.local('policy.json'),
        agents: ['reader'],
        principal: 'box:reader',
        sha256: pin.sha256,
        stateRoot: pin.stateRoot,
      },
    ],
  };
  const config = work.local('mount.json');
  writeJSON(config, cfg);
  return config;
}
