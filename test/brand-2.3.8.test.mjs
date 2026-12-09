import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));

test('product is renamed to Lumielle (2.3.x)', () => {
  const pkg = json('package.json');
  // 允许预发布后缀（如 2.3.10-rc.1）；版本线仍要求 2.3.x 且 patch >= 8
  const versionMatch = /^2\.3\.(\d+)(?:-[0-9A-Za-z.-]+)?$/.exec(pkg.version);
  assert.ok(versionMatch, `expected 2.3.x version, got ${pkg.version}`);
  assert.ok(Number(versionMatch[1]) >= 8, `expected >= 2.3.8, got ${pkg.version}`);
  assert.match(pkg.description, /Lumielle/);
});

test('status exposes Lumielle product identity and keeps the technical package id', () => {
  const src = read('lib/index.js');
  assert.match(src, /name: 'Lumielle'/);
  assert.match(src, /id: 'lumielle'/);
  assert.match(src, /zh: '星语'/);
  assert.match(src, /formerName: 'DeepSeek-memory-partner'/);
  assert.match(src, /packageName: '@local\/dsmp'/);
  assert.doesNotMatch(src, /name: 'DeepSeek-memory-partner'/);
});

test('client shows Lumielle as the product and Rune as the kernel', () => {
  const src = read('lib/client.js');
  assert.match(src, /Lumielle（星语）/);
  assert.match(src, /产品 Lumielle/);
  assert.match(src, /记忆内核 \$\{kernelLabel\}/);
});

test('README leads with Lumielle and explains the historical technical id', () => {
  const src = read('README.md');
  assert.match(src, /^# Lumielle（星语）/);
  assert.match(src, /历史技术标识/);
});

test('technical ids stay for compatibility', () => {
  const patch = read('cordis.patch.yml');
  assert.match(patch, /id: dsmp/);
  assert.match(patch, /name: '@local\/dsmp'/);
  const tools = read('lib/tools.js');
  assert.match(tools, /TOOL_PREFIX = 'dsmp_memory_'/);
});

test('kernel stays Rune 3.1.3 under the historical package name', () => {
  const kernel = json('vendor/memory/package.json');
  assert.equal(kernel.name, '@local/deepseek-memory');
  assert.equal(kernel.displayName, 'Rune');
  assert.equal(kernel.version, '3.1.3');
});
