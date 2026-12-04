import path from 'node:path';
import { PLUGIN_ROOT, resolveDshHome as dshHome } from '../vendor/memory/src/local-paths.mjs';

/**
 * DSH home directory. The desktop app sets DSH_HOME for the host process; the
 * fallback keeps standalone scripts (tests, CLI helpers) working.
 */
export { PLUGIN_ROOT, dshHome };

/** DSMP's own state directory inside the DSH home. */
export function dsmpHome() {
  return path.join(dshHome(), 'dsmp');
}

export function pluginFile(...parts) {
  return path.join(PLUGIN_ROOT, ...parts);
}
