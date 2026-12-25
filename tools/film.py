# Films every exercise in the gym as a short looping MP4 plus a poster. Needs: node tools/serve.mjs . 8123
import sys,base64,subprocess,time,os
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../web/media/ex'); SIZE=720; FPS=30
only=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1]!='all' else None
JS='''async ([id,a,b,n,loops,sec])=>{const m=MOVES[id];if(st.move!==m){st.setMove(m)}const out=[];for(let i=a;i<b;i++){const T=i/%d;st.frame((T/sec)%%1,T);out.push(st.r.domElement.toDataURL('image/jpeg',.95).slice(23))}return out}'''%FPS
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg=b.new_page(viewport={'width':SIZE,'height':SIZE}); pg.goto('http://localhost:8123/tools/shot.html'); pg.wait_for_function('window.ready',timeout=20000)
    pg.evaluate('async ([s])=>{await mk(s,s,{shadow:2048,gym:makeGym})}',[SIZE])
    ids=pg.evaluate('Object.entries(MOVES).map(([k,m])=>[k,m.sec,m.loops||1])')
    for id_,sec,loops in ids:
        if only and id_ not in only: continue
        t=time.time(); n=round(sec*loops*FPS); s2=n/FPS/loops
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r',str(FPS),'-i','-','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','medium','-crf','24','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-an',f'{ROOT}/{id_}.mp4'],stdin=subprocess.PIPE)
        for a in range(0,n,12):
            for f in pg.evaluate(JS,[id_,a,min(n,a+12),n,loops,s2]): ff.stdin.write(base64.b64decode(f))
        ff.stdin.close(); ff.wait()
        pt=(pg.evaluate('id=>MOVES[id].poster',id_) or .42)
        d=pg.evaluate('([id,t])=>{st.setMove(MOVES[id]);st.frame(t,0);return st.r.domElement.toDataURL("image/png")}',[id_,pt]); open(f'/tmp/p_{id_}.png','wb').write(base64.b64decode(d.split(',')[1]))
        subprocess.run(['convert',f'/tmp/p_{id_}.png','-resize','480x480','-quality','82','-sampling-factor','4:2:0','-interlace','JPEG',f'{ROOT}/{id_}.jpg'])
        print(id_,n,'f',round(time.time()-t,1),'s',os.path.getsize(f'{ROOT}/{id_}.mp4')//1024,'KB',flush=True)
    b.close()
