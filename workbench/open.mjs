#!/usr/bin/env node
/**
 * 由「记忆工作台.lnk」→ open.vbs → 本脚本。默认进入 DSH 内的记忆页，
 * 无法连接 DSH 或传入 --legacy 时打开本地旧版工作台。
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { readSettings } from '../lib/settings.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.WORKBENCH_PORT || 7351);
const BASE = `http://127.0.0.1:${PORT}/`;

async function alive(timeout = 1200) {
  try {
    const r = await fetch(BASE + 'api/state', { signal: AbortSignal.timeout(timeout) });
    return r.ok;
  } catch {
    return false;
  }
}

function openBrowser(url) {
  const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

async function dshMemoryUrl() {
  const settings = readSettings();
  const readBridge = JSON.parse(fs.readFileSync(path.join(settings.bridge.dir, 'config.json'), 'utf8'));
  const target = new URL(readBridge.dsh.baseUrl);
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)
    || target.username || target.password) return '';
  const url = new URL('/', target);
  const probe = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
  if (probe.status >= 500) return '';
  let token = String(readBridge.dsh.authToken || '');
  if (!token) {
    const client = await import('../components/DSH-QQ-bridge/src/dsh-client.js').catch(() => null);
    token = client?.discoverDshLaunchToken?.() || '';
  }
  if (token) url.searchParams.set('token', token);
  url.hash = 'dsmp-memory';
  return url.href;
}

if (!process.argv.includes('--legacy') && !process.env.WORKBENCH_NO_OPEN) {
  const target = await dshMemoryUrl().catch(() => '');
  if (target) {
    openBrowser(target);
    process.exit(0);
  }
}

let started = false;
if (!(await alive())) {
  const child = spawn(process.execPath, [path.join(HERE, 'server.mjs'), '--port', String(PORT)], {
    cwd: HERE,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  started = true;

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 400));
    if (await alive(800)) break;
  }
}

if (!process.env.WORKBENCH_NO_OPEN) openBrowser(BASE);
if (process.env.WORKBENCH_VERBOSE) {
  console.log(`${started ? '已启动服务' : '服务已在运行'} · ${BASE} · ${(await alive(800)) ? 'ok' : 'unreachable'}`);
}
