import config from '../config.js';
import { localStore } from './local.js';
export async function openStore() {
  if (config.api) return (await import('./api.js')).apiStore(config.api);
  if (window.claude?.use) { const m = await import('./claude.js'); return (await m.claudeStore().catch(() => null)) || { ...localStore('blocked'), ...m.extras() }; }
  return localStore();
}
