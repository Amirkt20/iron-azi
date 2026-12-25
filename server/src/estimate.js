// Asks Claude for the foods and calories in a photo or a sentence. The questions and the clean-up are the page's own code.
import Anthropic from '@anthropic-ai/sdk';
import { photoPrompt, textPrompt, cleanItems } from '../../web/js/core/ai.js';
const n = { type: 'number' }, t = { type: 'string' };
const SCHEMA = { type: 'object', additionalProperties: false, required: ['items', 'note'], properties: { note: t, items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'g', 'kcal', 'p', 'c', 'f', 'sure'], properties: { name: t, g: n, kcal: n, p: n, c: n, f: n, sure: n } } } } };
export const later = Symbol('worth another try');

export function estimator({ claude }) {
  if (!claude.key) return null;
  const client = new Anthropic({ apiKey: claude.key, baseURL: claude.baseURL, timeout: 60000, maxRetries: 1 });
  async function ask(content) {
    let r; try { r = await client.messages.create({ model: claude.model, max_tokens: 8000, messages: [{ role: 'user', content }], output_config: { effort: claude.effort, format: { type: 'json_schema', schema: SCHEMA } } }); } catch (e) {
      const s = e?.status, busy = s === 429 || s === 529; throw Object.assign(new Error(`Claude API: ${s || e.name}`), { code: s === 401 || s === 403 ? 'not_configured' : busy ? 'rate_limited' : 'upstream_error', [later]: busy || !s || s >= 500 || s === 408 });
    }
    // Anything but a normal ending may hold half an answer, so it is not used.
    if (r.stop_reason !== 'end_turn') throw Object.assign(new Error(`stopped: ${r.stop_reason}`), { code: 'upstream_error', [later]: r.stop_reason === 'schema_enforcement_failed' });
    try { return cleanItems(JSON.parse(r.content.filter(b => b.type === 'text').map(b => b.text).join(''))); } catch { throw Object.assign(new Error('answer was not JSON'), { code: 'upstream_error', [later]: true }); }
  }
  return { photo: (bytes, type, hint) => ask([{ type: 'image', source: { type: 'base64', media_type: type, data: bytes.toString('base64') } }, { type: 'text', text: photoPrompt(hint) }]), text: s => ask([{ type: 'text', text: textPrompt(s) }]) };
}
