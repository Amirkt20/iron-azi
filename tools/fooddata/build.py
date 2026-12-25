#!/usr/bin/env python3
"""Builds web/data/foods.json (curated, Persian names) and web/data/foods-ext.json (7,000+ BLS items, English)."""
import json, re, sys, os
H=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(H,'../../web/data')
bls=json.load(open(sys.argv[1])); us={x['id'][-6:]:x for x in json.load(open(sys.argv[2])) if x['id'][-6:].isdigit()}
def B(c): v=bls[c]; return [v['kcal'],v['p'],v['c'],v['f']]
def U(i): v=us[i]; return [v['calories'],v['protein'],v['carbs'],v['fat']]
ing={}
for l in open(f'{H}/ingredients.txt'):
    l=l.strip()
    if not l: continue
    if '=' in l: k,v=l.split('=',1); ing[k.strip()]=[float(x) for x in v.split()]
    else: k,c=l.split(); ing[k]=B(c)
rec={}
for l in open(f'{H}/recipes.txt'):
    l=l.strip()
    if not l or l[0]=='#': continue
    n,y,items=l.split('|'); tot=[0]*4
    for it in items.split():
        k,g=it.split('='); 
        for i in range(4): tot[i]+=ing[k][i]*float(g)/100
    rec[n]=[t/float(y)*100 for t in tot]
foods=[];seen=set()
for ln,l in enumerate(open(f'{H}/foods.txt'),1):
    l=l.rstrip('\n')
    if not l or l[0] in '#@': continue
    p=l.split('|'); assert len(p)==7,(ln,len(p),l)
    id_,fa,en,al,cat,ref,sv=p; assert id_ not in seen,(ln,id_); seen.add(id_)
    k,rest=ref.split(':',1)
    if k=='b': v,src=B(rest),'bls'
    elif k=='u': v,src=U(rest),'usda'
    elif k=='r': v,src=rec[rest],'recipe'
    elif k=='n': nums,src=rest.rsplit(':',1); v=[float(x) for x in nums.split(',')]
    elif k=='p':
        q=rest.split(':'); nums=[float(x) for x in q[0].split(',')]; src=q[1]; f=100/nums[1]
        if len(nums)==5: v=[nums[0]*f,nums[2]*f,nums[3]*f,nums[4]*f]
        else: m=U(q[3]); s=nums[0]*f/m[0]; v=[nums[0]*f]+[m[i]*s for i in (1,2,3)]
    serv=[]
    for s in sv.split(';'): n,g=s.split('='); serv.append([n,float(g) if '.' in g else int(g)])
    # sanity: macros should explain the calories (fibre, alcohol and polyols explain small gaps)
    est=4*v[1]+4*v[2]+9*v[3]
    if v[0]>25 and abs(est-v[0])/v[0]>.16 and id_ not in ('vodka','beer','wine'): print('check',id_,round(v[0]),round(est))
    foods.append(dict(id=id_,fa=fa,en=en,al=[a for a in al.split(',') if a],cat=cat,k=round(v[0],1) if v[0]<10 else round(v[0]),p=round(v[1],1),c=round(v[2],1),f=round(v[3],1),s=serv,src=src))
os.makedirs(OUT,exist_ok=True)
w=lambda n,a: open(f'{OUT}/{n}','w',encoding='utf8').write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in a)+'\n]\n')
w('foods.json',foods)
ext=[[c,v['en'],v['kcal'],v['p'],v['c'],v['f']] for c,v in sorted(bls.items()) if v['src']=='bls-4.0']
w('foods-ext.json',ext)
from collections import Counter
print(len(foods),'curated',Counter(f['src'] for f in foods),'| ext',len(ext), os.path.getsize(f'{OUT}/foods.json')//1024,'KB',os.path.getsize(f'{OUT}/foods-ext.json')//1024,'KB')
if '-v' in sys.argv:
    for n in rec: print(n,[round(x,1) for x in rec[n]])
