import json,collections,requests,sys
sys.stdout.reconfigure(encoding='utf-8')
src=open('build.py',encoding='utf-8').read()
exec(src.split("def match")[0].replace("raw=json.load(open('raw.json',encoding='utf-8'))",""))
import os
raw=json.load(open('raw.json',encoding='utf-8'))+(json.load(open('raw_old.json',encoding='utf-8')) if os.path.exists('raw_old.json') else [])
B=json.load(open('bld.json',encoding='utf-8'))
P="https://ongyeol-proxy.woojin-apr.workers.dev/bld"
def items(j):
  try:
    it=j['response']['body']['items']
    if not it: return []
    it=it['item']; return it if isinstance(it,list) else [it]
  except Exception: return []
def alltitles(e):
  t=items(e['title'])
  tc=int(e['title']['response']['body'].get('totalCount') or 0) if 'response' in e['title'] else 0
  pg=2
  while len(t)<tc:
    r=requests.get(P,params={"op":"getBrTitleInfo","pnu":e['pnu'],"numOfRows":100,"pageNo":pg},timeout=40).json()
    got=items(r)
    if not got: break
    t+=got;pg+=1
  return t
def match(x,c):
  gu,nm,_=c
  if x['gu']!=gu: return False
  return x['aptNm'].startswith(nm[:-1]) if nm.endswith('*') else x['aptNm']==nm
def num(v):
  try: return float(v)
  except: return 0
def day(s):
  s=(s or '').strip()
  return f"{s[:4]}.{s[4:6]}.{s[6:8]}" if len(s)==8 else ''
cx=[]
for c in C:
  tr=[x for x in raw if not x.get('cdealType') and x.get('dealingGbn')!='직거래' and match(x,c)]
  if not tr: continue
  ents=B.get(c[2],[])
  apr='';hh=0;dongs=0;maxf=0;aprs=[];vl=0;pk=0;plat=0;tot=0;main=None
  for e in ents:
    rc=items(e['recap']);ts=[x for x in alltitles(e) if '주택' in (x.get('mainPurpsCdNm') or '') or '아파트' in (x.get('mainPurpsCdNm') or '') or num(x.get('hhldCnt'))>0]
    rh=sum(num(r.get('hhldCnt')) for r in rc); th=sum(num(x.get('hhldCnt')) for x in ts)
    hh+=max(rh,th); dongs+=len([x for x in ts if num(x.get('hhldCnt'))>0])
    maxf=max([maxf]+[int(num(x.get('grndFlrCnt'))) for x in ts])
    ra=[day(r.get('useAprDay')) for r in rc if day(r.get('useAprDay'))]
    if ra: aprs.append((10**9,ra[0]))
    w=collections.Counter()
    for x in ts:
      if day(x.get('useAprDay')): w[day(x.get('useAprDay'))]+=num(x.get('hhldCnt'))+0.1
    if w: aprs.append(w.most_common(1)[0][::-1])
    for r in rc:
      if main is None or num(r.get('hhldCnt'))>num(main.get('hhldCnt')): main=r
      pk+=num(r.get('totPkngCnt')); plat+=num(r.get('platArea')); tot+=num(r.get('totArea'))
  apr=sorted(aprs,key=lambda z:(-z[0],z[1]))[0][1] if aprs else ''
  info={"apr":apr,"hh":int(hh),"dong":dongs,"maxf":maxf,"vl":round(num(main.get('vlRat')),1) if main else 0,"pk":int(pk),"plat":round(plat),"tot":round(tot),"by":int(tr[0].get('buildYear') or 0)}
  ty=collections.defaultdict(list)
  for x in tr:
    a=float(x['excluUseAr'])
    if a<49: continue
    ty[str(int(a))].append([int(f"{int(x['dealYear'])%100:02d}{int(x['dealMonth']):02d}{int(x['dealDay']):02d}"),int(x['dealAmount'].replace(',','')),int(x['floor'] or 0),a])
  ty={k:{"lo":min(z[3] for z in v),"hi":max(z[3] for z in v),"x":[z[:3] for z in sorted(v)]} for k,v in ty.items()}
  jb=collections.Counter(x['jibun'] for x in tr).most_common(1)[0][0]
  cx.append({"n":c[2],"g":c[0],"d":tr[0]['umdNm'],"jb":jb,"r":REG.get(c[0],"et"),"i":info,"t":ty})
  print(c[2],info,{k:len(v['x']) for k,v in ty.items()})
json.dump({"cx":cx},open('data2.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
import os;print(os.path.getsize('data2.json'), sum(len(v['x']) for c in cx for v in c['t'].values()))
