# The pictures in docs/, taken from the real app with a made-up diary. Needs: node tools/serve.mjs . 8123
import json, os, sys
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../docs'); os.makedirs(OUT, exist_ok=True); URL = 'http://localhost:8123/web/index.html'
KIAN = dict(name='Kian', sex='m', age=0, build=0, skin=2, eyes='hazel', hair='curly', hairC='espresso', beard='short', glasses='square', frame='black', lens='clear', wear='none', wearC='black', top='tank', topC='black', bottom='shorts', bottomC='red', shoes='white', ink='none', ears='none', wraps=True)
MAYA = dict(name='Maya', sex='f', age=0, build=1, skin=7, eyes='dark', hair='afro', hairC='black', beard='none', glasses='none', frame='black', lens='clear', wear='band', wearC='yellow', top='crop', topC='yellow', bottom='shorts', bottomC='black', shoes='yellow', ink='none', ears='hoops', wraps=False)
SEED = '''(coach) => {
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }; let k = 0; const L = 2010;
  const meal = (slot, name, food, qty, unit, g, kcal, p, c, f) => ({ id: 'm' + (++k), at: Date.now() + k, slot, name, food, qty, unit, g, kcal, p, c, f }), act = (name, id, min, kcal, x = {}) => ({ id: 'a' + (++k), at: Date.now() + k, name, act: id, min, kcal, ...x }), M = a => Object.fromEntries(a.map(x => [x.id, x])), days = {};
  for (let i = -41; i < 0; i++) { const s = ((i * 37) % 11 + 11) % 11, base = 1420 + s * 52 + (i % 7 === 0 ? 560 : 0) + (i % 9 === 0 ? 240 : 0); days[day(i)] = { date: day(i), limit: L, closed: true, meals: M([meal('b', 'Oatmeal', 'oatmeal', 1, 'bowl', 250, Math.round(base * .2), 11, 40, 7), meal('l', 'Ghormeh sabzi with rice', 'chelogh', 1, 'plate', 500, Math.round(base * .42), 30, 78, 26), meal('d', 'Salmon with vegetables', 'salmon', 1, 'fillet', 220, Math.round(base * .3), 34, 18, 20), meal('s', 'Apple', 'apple', 1, 'piece', 150, Math.round(base * .08), 0, 20, 0)]), acts: i % 3 ? M([act('Guided workout', 'workout', 25 + s, 118 + s * 9)]) : {}, ...(i % 6 === 0 ? { w: Math.round((74.1 - i * .052 + (i % 4) * .08) * 10) / 10 } : {}) }; }
  days[day(0)] = { date: day(0), limit: L, meals: M([meal('b', 'Oatmeal', 'oatmeal', 1, 'bowl', 250, 268, 11, 42, 7), meal('b', 'Banana', 'banana', 1, 'piece', 120, 107, 1, 24, 0), meal('l', 'Ghormeh sabzi with rice', 'chelogh', 1, 'plate', 480, 615, 28, 72, 24), meal('s', 'Greek yogurt', 'yogurtgreek', 1, 'cup', 170, 165, 15, 7, 8)]), acts: M([act('Guided workout', 'workout', 30, 162), act('Walking', 'walk', 35, 96, { steps: 3900 })]) };
  const p = { id: 'demo1', type: 'person', name: 'Sara', sex: 'f', born: new Date().getFullYear() - 31, cm: 168, kg: 74.1, level: 'light', pace: 'mid', goal: 'lose', care: false, color: 0, cal: 'g', week: 1, made: 1, aim: { kg: 68, by: day(100), from: 76.3, since: day(-42) }, ...(coach ? { coach } : {}) };
  localStorage.setItem('azizjoon-v1', JSON.stringify({ people: { demo1: p }, days: { demo1: days }, foods: { demo1: {} } })); sessionStorage.setItem('aziz-me', 'demo1');
}'''
only = set(sys.argv[1:])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    def shot(name, page, w, h, coach=None, wait='.pic.live', then=None, dpr=2, ms=1500):
        if only and name not in only: return
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=dpr, has_touch=w < 700, is_mobile=w < 700, locale='en-GB'); g = c.new_page(); g.goto(URL); g.evaluate(SEED, coach); g.goto('about:blank'); g.goto(URL + '#' + page); g.wait_for_selector(wait, timeout=90000)
        if then: then(g)
        g.wait_for_timeout(ms); g.screenshot(path=f'{OUT}/{name}.jpg', type='jpeg', quality=84); c.close(); print(name, os.path.getsize(f'{OUT}/{name}.jpg') // 1024, 'KB')
    tab = lambda t: lambda g: (g.wait_for_timeout(600), g.click(f'.tabs button:has-text("{t}")'), g.wait_for_timeout(1500))
    shot('today', 'today', 1280, 800, dpr=1.5)
    shot('coach', 'coach', 1280, 800, KIAN, '.mirror.on', tab('Hair'), dpr=1.5)
    shot('phone-today', 'today', 390, 844, MAYA)
    shot('phone-goal', 'today', 390, 844, MAYA, then=lambda g: (g.click('.aim'), g.wait_for_timeout(500)))
    shot('phone-train', 'move-lunge', 390, 844, KIAN, '.film canvas')
    shot('phone-progress', 'progress', 390, 844, MAYA, 'svg', lambda g: (g.wait_for_timeout(500), g.get_by_role('button', name='Month').click(), g.wait_for_timeout(500), g.evaluate("scrollTo(0, document.querySelector('.finding').getBoundingClientRect().top - 84)")))
    if not only or 'share' in only: # what messengers show under a link to the page
        c = b.new_context(viewport=dict(width=1200, height=630)); g = c.new_page(); g.goto(URL.replace('index.html', 'manifest.webmanifest')); g.set_content('''<link rel="stylesheet" href="css/app.css"><style>
          body{width:1200px;height:630px;overflow:hidden;position:relative;background:linear-gradient(90deg,#131517f2 12%,#13151766 60%,#13151733),url(media/ui/gym-red.webp) 62% 50%/cover}
          h1{position:absolute;left:64px;top:150px;font-size:178px;font-weight:900;line-height:.88;letter-spacing:.01em}h1 b{display:block;color:var(--redhi);font-weight:900}p{position:absolute;left:68px;top:490px;font-size:33px;font-weight:500;line-height:1.3}
          img{position:absolute;max-width:none;filter:drop-shadow(0 0 26px #0009)}</style><h1>IRON<b>AZI</b></h1><p>Log what you eat. Train at home.<br>Build your own coach.</p>
          <img src="media/ui/p-kian.webp" style="height:600px;left:410px;top:88px"><img src="media/ui/p-maya.webp" style="height:600px;left:790px;top:88px"><img src="media/ui/cross.webp" style="height:720px;left:548px;top:16px">''')
        g.evaluate('document.fonts.ready'); g.wait_for_timeout(700); g.screenshot(path=f'{OUT}/../web/media/ui/share.jpg', type='jpeg', quality=84); c.close()
    b.close()
