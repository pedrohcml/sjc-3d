# lista as vias perto de um ponto: near.py x z raio
import json,math,sys,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web','data','chunks')
x,z,R=map(float,sys.argv[1:4])
ci,cj=int((x+12500)//500),int((z+10000)//500)
for i in (ci-1,ci,ci+1):
  for j in (cj-1,cj,cj+1):
    try: d=json.load(open(f'{D}/{i}_{j}.json',encoding='utf-8'))
    except FileNotFoundError: continue
    for ri,r in enumerate(d['r']):
      q=r[4]; best=(9e9,0,0)
      for k in range(0,len(q)-3,3):
        ax,az,bx,bz=q[k],q[k+2],q[k+3],q[k+5]; dx,dz=bx-ax,bz-az
        t=max(0,min(1,((x-ax)*dx+(z-az)*dz)/((dx*dx+dz*dz) or 1)))
        dd=math.hypot(ax+dx*t-x,az+dz*t-z)
        if dd<best[0]: best=(dd,k//3,q[k+1])
      if best[0]<R:
        print(f'{i}_{j}#{ri} cls{r[0]} w{r[1]} fl{r[2]} nid{r[3]} n{len(q)//3} d={best[0]:.1f}@{best[1]} y{best[2]:.1f} ends({q[0]:.0f},{q[1]:.1f},{q[2]:.0f})->({q[-3]:.0f},{q[-2]:.1f},{q[-1]:.0f}) sm{"Y" if len(r)>5 and r[5] else "-"} tal{"Y" if len(r)>6 and r[6] else "-"}')
