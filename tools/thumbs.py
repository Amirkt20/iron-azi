# The sheet with a picture of every choice, and the ready-made coaches. Needs: node tools/serve.mjs . 8123
import json, os, subprocess, sys, io, base64; from PIL import Image; HERE = os.path.dirname(os.path.abspath(__file__)); from looks import grid
OUT = os.path.join(HERE, '../web/media/ui/'); J = json.loads(subprocess.run(['node', '--input-type=module', '-e', "globalThis.document={createElement(){}};const L=await import(process.argv[1]);console.log(JSON.stringify({p:L.PRESETS,ids:{hair:L.STYLES,beard:L.BEARDS,glasses:L.GLASSES,wear:L.WEAR,tf:L.TOPS.f,tm:L.TOPS.m,bottom:L.BOTTOMS,ink:L.INK,ears:L.EARS}}))", 'file://' + os.path.realpath(os.path.join(HERE, '../web/js/coach/look.js'))], capture_output=True, text=True).stdout)
b = dict(age=0, skin=2, hairC='brown', eyes='brown', glasses='none', wear='none', ears='none', ink='none', top='tank', topC='grey', bottom='tights', bottomC='black', shoes='white', beard='none', wraps=False); ids = {k: [x['id'] for x in v] for k, v in J['ids'].items()}; S = []
MEN = 'none buzz crop quiff side slick curly mohawk afro locs knot mid'.split(); TURN = dict(pony=120, bun=128, braid=132, boxer=132, knot=112, mohawk=62, slick=62, side=-28, updo=30, locs=40, mid=40, long=40, wavy=40)
for h in ids['hair']: S.append(dict(look=dict(b, sex='m' if h in MEN else 'f', hair=h), view=dict(az=TURN.get(h, 38), el=5, d=.98 if h in ('updo', 'afro', 'mohawk') else .93, y=1.255 if h in ('updo', 'mohawk', 'afro') else 1.225 if h in ('long', 'wavy', 'locs', 'mid', 'bob', 'braid', 'boxer') else 1.24)))
for x in ids['beard']: S.append(dict(look=dict(b, sex='m', hair='crop', hairC='espresso', beard=x), view=dict(az=26, el=1, d=.66, y=1.195)))
for x in ids['glasses']: S.append(dict(look=dict(b, sex='m', hair='crop', hairC='espresso', glasses=x), view=dict(az=26, el=2, d=.60, y=1.235)))
for x in ids['wear']: S.append(dict(look=dict(b, sex='f', hair='bob', wear=x, wearC='blue'), view=dict(az=30, el=4, d=.93, y=1.245)))
for s in 'fm':
    for x in ids['t' + s]: S.append(dict(look=dict(b, sex=s, hair='pony' if s == 'f' else 'crop', top=x, topC='blue'), view=dict(az=20, el=3, d=1.42, y=.965)))
for x in ids['bottom']: S.append(dict(look=dict(b, sex='f', hair='pony', bottom=x, bottomC='blue'), view=dict(az=28, el=4, d=1.9, y=.44)))
for x in ids['ink']: S.append(dict(look=dict(b, sex='f', hair='bun', top='crop', ink=x), view=dict(az=66, el=6, d=.62, y=.985, x=.16)))
for x in ids['ears']: S.append(dict(look=dict(b, sex='f', hair='bun', ears=x), view=dict(az=58, el=2, d=.50, y=1.205, z=.01)))
for s in S: s['move'] = 'idle' if s['view']['y'] < 1.1 else None; s['t'] = .1
grid(S, 8, 300, 300, '/tmp/picks.jpg', floor=False, shadow=1024, bg='#363c42'); im = Image.open('/tmp/picks.jpg'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS); im.save(OUT + 'picks.webp', quality=80, method=6); print(len(S), im.size)

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); pg = br.new_page(viewport={'width': 900, 'height': 900}); pg.goto('http://localhost:8123/tools/looks.html'); pg.wait_for_function('window.ready', timeout=30000)
    for l in J['p']:
        u = pg.evaluate('([l,v])=>one(l,"cross",.1,v,1008,1200)', [l, dict(az=12, el=3, d=2.45, y=1.0)]); im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA').resize((630, 750), Image.LANCZOS); im.save(f"{OUT}p-{l['name'].lower()}.webp", quality=82, method=6)
    br.close()
