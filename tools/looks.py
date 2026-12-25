# Contact sheets of coaches. Needs: node tools/serve.mjs . 8123
import base64, json, os, sys
from playwright.sync_api import sync_playwright
def grid(shots, cols, w, h, file, port=8123, **o):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); pg = b.new_page(viewport={'width': 900, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type in ('error', 'warning') and 'GPU stall' not in m.text and errs.append(m.text)); pg.goto(f'http://localhost:{port}/tools/looks.html'); pg.wait_for_function('window.ready', timeout=30000)
        try: u = pg.evaluate('([l,c,w,h,o])=>grid(l,c,w,h,o)', [shots, cols, w, h, o]); open(file, 'wb').write(base64.b64decode(u.split(',')[1])); print(file, 'ms per look', [round(x) for x in pg.evaluate('times')])
        finally: print('\n'.join(errs[:8])); b.close()
