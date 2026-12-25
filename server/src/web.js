// Hands out the page itself, for set-ups without a separate web server or CDN.
import { fileURLToPath } from 'node:url'; import files from '@fastify/static';
const root = fileURLToPath(new URL('../../web/', import.meta.url));
export const CSP = "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export async function web(app) {
  app.get('/js/config.js', (req, reply) => reply.header('cache-control', 'no-cache').type('text/javascript; charset=utf-8').send("export default { api: '/api' };\n"));
  await app.register(files, { root, cacheControl: false, setHeaders: (reply, path) => reply.headers({ 'content-security-policy': CSP, 'referrer-policy': 'same-origin', 'cache-control': /\/(media|fonts|vendor)\//.test(path) ? 'public, max-age=604800' : 'no-cache' }) });
}
