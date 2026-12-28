// Lets the installed app open without a connection. Only the page's own files are kept; diary data never is.
const KEEP = 'iron-azi-1', BIG = /\/(media|fonts|vendor)\//;
const FIRST = [ // all the app needs to open without a connection; films and the 3D coach are added as they are used
  './', 'css/app.css', 'data/foods.json', 'data/exercises.json', 'js/app.js', 'js/chart.js',
  'js/coach/look.js', 'js/config.js', 'js/core/ai.js', 'js/core/engine.js', 'js/core/names.js', 'js/core/say.js', 'js/store/api.js',
  'js/store/index.js', 'js/store/local.js', 'js/ui.js', 'js/views/chart.js', 'js/views/coach.js', 'js/views/entry.js', 'js/views/food.js', 'js/views/goal.js',
  'js/views/move.js', 'js/views/people.js', 'js/views/today.js', 'js/views/workout.js', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2',
  'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-700-normal.woff2', 'fonts/big-shoulders-latin-wght-normal.woff2', 'media/ui/cross.webp', 'media/ui/hello.webp', 'media/ui/flex.webp',
  'media/ui/think.webp', 'media/ui/cheer.webp', 'media/ui/gym-tall.webp', 'media/ui/gym-wide.webp', 'media/ui/gym-red.webp', 'media/ui/gym-blue.webp',
  'media/ui/press.webp', 'media/ui/rubber.webp',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(KEEP).then(c => c.addAll(FIRST)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(a => Promise.all(a.filter(k => k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const save = async (req, r) => { if (r.ok && r.status === 200 && r.type === 'basic') await (await caches.open(KEEP)).put(req, r.clone()); return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/api\//.test(u.pathname)) return;
  if (e.request.headers.has('range')) return; // video players ask for pieces; the browser's own cache handles those
  if (BIG.test(u.pathname)) return e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => save(e.request, r))));
  const key = e.request.mode === 'navigate' ? './' : e.request; // code and page: newest first, the kept copy when offline
  e.respondWith(fetch(e.request).then(r => save(key, r)).catch(async () => (await caches.match(key)) || Response.error()));
});
