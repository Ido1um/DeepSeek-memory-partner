import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dshHome } from './paths.js';

let devReload = 0;

/**
 * Load a sibling module.
 *
 * Two things make edits visible without a full DSH restart:
 *  - production: the cache-busting `?v=<mtime>` query forces Node to evaluate a
 *    fresh module after a bundle toggle instead of reusing the ESM cache;
 *  - development: while <DSH_HOME>/dsmp/dev-reload.flag exists, each load uses
 *    a fresh file URL, even when copying a file preserves its mtime.
 */
export async function loadModule(name, { dshHome: homeOverride } = {}) {
  const url = new URL(`./${name}`, import.meta.url);
  const home = homeOverride || dshHome();
  const flag = path.join(home, 'dsmp', 'dev-reload.flag');

  if (fs.existsSync(flag)) {
    return import(`${url.href}?dev=${++devReload}`);
  }
  const stat = fs.statSync(fileURLToPath(url));
  return import(`${url.href}?v=${Math.round(stat.mtimeMs)}`);
}

export { pathToFileURL };
