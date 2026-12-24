import json,sys
sys.stdout.reconfigure(encoding='utf8')
R=json.load(open('routes.json',encoding='utf8'))['elements']
A=json.load(open('area.json',encoding='utf8'))['elements']
N={e['id']:e for e in A if e['type']=='node'};W={e['id']:e for e in A if e['type']=='way'}
for rid in (66844,5394735,66880,5390307,68606,5394882,66882,14092936):
  r=next(x for x in R if x['id']==rid);print('\n##',r['tags']['name'])
  out=[]
  for m in r['members']:
    if m['type']=='node' and m['ref'] in N:
      n=N[m['ref']];out.append(f"{n['tags'].get('name')}[{m['role']}]({n['lat']:.5f},{n['lon']:.5f})")
  print(' > '.join(out))
r=next(x for x in R if x['id']==66880)
print('\nWAYS line2')
for m in r['members']:
  if m['type']=='way' and m['ref'] in W and not m['role']:
    w=W[m['ref']];g=w['geometry'];print(m['ref'],len(g),(g[0]['lat'],g[0]['lon']),(g[-1]['lat'],g[-1]['lon']),{k:v for k,v in w['tags'].items() if k in('name','oneway','maxspeed','surface','embedded','service','gauge')})
