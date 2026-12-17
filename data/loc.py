import json,sys,math
meta=json.load(open('D:/sjc-3d/web/data/meta.json',encoding='utf-8')); N=meta['names']
def near(x,z,R):
    print(f'== {x},{z} R{R}')
    i,j=int((x-meta['gx0'])//meta['ch']),int((z-meta['gz0'])//meta['ch'])
    for a in (-1,0,1):
        for b in (-1,0,1):
            try: d=json.load(open(f'D:/sjc-3d/web/data/chunks/{i+a}_{j+b}.json',encoding='utf-8'))
            except FileNotFoundError: continue
            k=f'{i+a}_{j+b}'
            for s in 'rg':
                for n,r in enumerate(d.get(s) or []):
                    q=r[4]; b_=min(((math.hypot(q[t]-x,q[t+2]-z),t//3) for t in range(0,len(q),3)))
                    if b_[0]<R: print(k,s,n,N[r[3]] if r[3]>=0 else '-','cls',r[0],'w',r[1],'fl',r[2],'n',len(q)//3,'d%.1f@%d'%b_,q[b_[1]*3:b_[1]*3+3],'tal',([r[6][0]]+r[6][1+b_[1]*4:5+b_[1]*4]) if len(r)>6 and r[6] else '-')
            for key,st in (('bm',6),('ln',3)):
                for n,f in enumerate(d.get(key) or []):
                    q=f[2:] if key=='ln' else f[:len(f)//6*6]; b_=min((math.hypot(q[t]-x,q[t+2]-z),t//st) for t in range(0,len(q),st))
                    if b_[0]<R: print(k,key,n,f[:2] if key=='ln' else len(f)%6,'n',len(q)//st,'d%.1f@%d'%b_,q[:3],q[-3:])
if __name__=='__main__':
    a=list(map(float,sys.argv[1:]))
    for t in range(0,len(a),3): near(*a[t:t+3])
