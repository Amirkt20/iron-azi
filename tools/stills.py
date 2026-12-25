# Gym backdrops, transparent stills of the coach for places without live 3D, the training photo, the floor texture and the app icons.
# Needs: node tools/serve.mjs . 8123
import sys,base64,io,os
from playwright.sync_api import sync_playwright
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../web/media/ui'); what=set(sys.argv[1:]) or {'rooms','stills','train','icons','floor'}
JS='''async (o)=>{const c=document.createElement('canvas');document.body.append(c);const st=await Stage.open(c,{preserve:true,dpr:1,shadow:2048,...(o.gym?{gym:()=>makeGym(...o.gym)}:{bg:null,floor:false})});st.size(o.w,o.h);
 if(o.fov){st.cam.fov=o.fov;st.cam.updateProjectionMatrix()} if(o.id)st.setMove(MOVES[o.id]||SCENES[o.id]); st.view={...o.v}; let u;
 if(o.room){const r=st.backdrop(o.blur,o.dim);u=r.toDataURL('image/png')} else {if(o.gym)st.backdrop(o.blur,o.dim);st.frame(o.t,o.time??.5);u=c.toDataURL('image/png')} st.dispose();c.remove();return u}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg=b.new_page(viewport={'width':900,'height':900}); pg.goto('http://localhost:8123/tools/shot.html'); pg.wait_for_function('window.ready',timeout=20000)
    def shot(**o): return Image.open(io.BytesIO(base64.b64decode(pg.evaluate(JS,o).split(',')[1])))
    RED,BLUE=['#ff3a32',1],['#2f7bff',1.5]
    if 'rooms' in what:
        for n,g,w,h,v,fov,blur,dim in [('gym-wide',['#ff3a32',1.7],2000,1100,dict(az=-6,el=3,d=3.3,y=1.02,x=-.25),34,3.2,.90),('gym-tall',['#ff3a32',1.7],1000,1400,dict(az=-6,el=3,d=2.9,y=1.10,x=.34),42,3.2,.90),('gym-red',['#ff3a32',3.0],1800,800,dict(az=8,el=2,d=2.9,y=1.10,x=.2),27,2.8,.95),('gym-blue',['#3f86ff',3.4],1800,800,dict(az=-10,el=2,d=2.9,y=1.10,x=-.1),27,2.8,.95)]:
            im=shot(room=1,gym=g,w=w,h=h,v=v,fov=fov,blur=blur,dim=dim).convert('RGB'); im.save(f'{OUT}/{n}.webp',quality=80,method=6); print(n,im.size)
    hero=dict(az=12,el=3,d=2.45,y=1.0) # the same camera as HERO in web/js/ui.js
    if 'stills' in what:
        for id,t in [('cross',.1),('hello',.12),('cheer',.25),('think',.2),('flex',.5)]:
            im=shot(id=id,t=t,v={**hero,**({'y':1.045} if id=='cheer' else {})},w=1260,h=1500).convert('RGBA'); im.save(f'{OUT}/{id}.webp',quality=86,method=6); print(id,im.size)
    if 'train' in what:
        im=shot(id='press',t=.03,time=0,v=dict(az=20,el=2,d=3.3,y=.82),w=840,h=1000).convert('RGBA'); im.save(f'{OUT}/press.webp',quality=86,method=6) # the same camera as TRAIN in web/js/coach/studio.js
    if 'icons' in what:
        room=shot(room=1,gym=['#ff3a32',2.4],w=1024,h=1024,v=dict(az=0,el=0,d=2.2,y=1.32),fov=30,blur=9,dim=.9).convert('RGBA'); f=shot(id='cross',t=.1,v=dict(az=14,el=2,d=1.42,y=1.235),w=1024,h=1024).convert('RGBA'); room.alpha_composite(f)
        for n in (512,192,180): room.convert('RGB').resize((n,n),Image.LANCZOS).save(f'{OUT}/icon-{n}.png')
    b.close()
if 'floor' in what: # black rubber granulate with a few coloured flecks, made to repeat without a seam
    import random,math; from PIL import ImageDraw
    random.seed(7); S=640; k=2; im=Image.new('RGB',(S*k,S*k),'#131517'); d=ImageDraw.Draw(im); C=['#1b1e21']*9+['#22262a']*6+['#0e1011']*8+['#2c3136']*3+['#3a4147']*1; F=['#5a1d20','#24395a','#4a4f55']
    def blob(x,y,r,c):
        pts=[(x+r*random.uniform(.55,1)*math.cos(a),y+r*random.uniform(.55,1)*math.sin(a)) for a in [i*math.pi/4+random.uniform(-.2,.2) for i in range(8)]]
        for dx in(-S*k,0,S*k):
            for dy in(-S*k,0,S*k): d.polygon([(a+dx,b+dy) for a,b in pts],fill=c)
    for _ in range(9000): blob(random.uniform(0,S*k),random.uniform(0,S*k),random.uniform(2,6.5),random.choice(C))
    for _ in range(170): blob(random.uniform(0,S*k),random.uniform(0,S*k),random.uniform(2.5,6),random.choice(F))
    Image.blend(im.resize((S,S),Image.LANCZOS),Image.new('RGB',(S,S),'#131517'),.42).save(f'{OUT}/rubber.webp',quality=62,method=6)
