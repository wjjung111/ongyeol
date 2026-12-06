import json,requests,collections,sys
exec(open('build.py',encoding='utf-8').read().split("REG=")[0].replace("raw=json.load(open('raw.json',encoding='utf-8'))",""))
raw=json.load(open('raw.json',encoding='utf-8'))
codes={}
for line in open(r'C:/Users/wjjun/mcp/real-estate-mcp/src/real_estate/resources/region_codes.txt' if False else sys.argv[1],encoding='utf-8'):
  p=line.rstrip('\n').split('\t')
  if len(p)>=2 and p[1].startswith('서울특별시 '): codes[p[1]]=p[0]
def match(x,c):
  gu,nm,_=c
  if x['gu']!=gu: return False
  return x['aptNm'].startswith(nm[:-1]) if nm.endswith('*') else x['aptNm']==nm
P="https://ongyeol-proxy.woojin-apr.workers.dev/bld"
out={}
import time
def get(op,pnu,n):
  for t in range(4):
    try:
      r=requests.get(P,params={"op":op,"pnu":pnu,"numOfRows":n},timeout=40)
      return r.json()
    except Exception as e:
      time.sleep(2+t*3)
  return {"error":r.text[:200]}
for c in C:
  js=collections.Counter((x['umdNm'],x['jibun'],x['aptNm']) for x in raw if match(x,c))
  res=[]
  seen=set()
  for (umd,jb,an),_ in js.most_common():
    if (umd,jb) in seen or not jb: continue
    seen.add((umd,jb))
    b=codes.get(f"서울특별시 {c[0]} {umd}")
    m,_,s=jb.partition('-')
    if not m.isdigit(): continue
    pnu=f"{b}1{int(m):04d}{int(s or 0):04d}"
    rec=get("getBrRecapTitleInfo",pnu,50)
    tit=get("getBrTitleInfo",pnu,100)
    res.append({"apt":an,"umd":umd,"jibun":jb,"pnu":pnu,"recap":rec,"title":tit})
  out[c[2]]=res
  print(c[2],len(res),file=sys.stderr)
json.dump(out,open('bld.json','w',encoding='utf-8'),ensure_ascii=False)
