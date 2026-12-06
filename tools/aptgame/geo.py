import json,requests,sys,os
sys.stdout.reconfigure(encoding='utf-8')
import os; K=os.environ.get("VWORLD_KEY","")  # 브이월드 키(옵시디언 API 키 모음)
D=json.load(open('data2.json',encoding='utf-8'))
H={"Referer":"https://wjjung111.github.io/"}
def s(q,typ,cat=None):
  p={"service":"search","request":"search","version":"2.0","size":5,"page":1,"query":q,"type":typ,"format":"json","errorformat":"json","key":K,"domain":"https://wjjung111.github.io"}
  if cat:p["category"]=cat
  r=requests.get("https://api.vworld.kr/req/search",params=p,headers=H,timeout=30).json()
  try: return r['response']['result']['items']
  except Exception: return []
for c in D['cx']:
  q=f"서울특별시 {c['g']} {c['d']} {c['jb']}"
  it=s(q,'address','parcel')
  how='addr'
  if not it:
    it=[x for x in s(c['n'].split(' ')[-1],'place') if c['g'] in (x.get('address',{}).get('parcel','')+x.get('address',{}).get('road',''))];how='place'
  if it:
    p=it[0]['point'];c['xy']=[round(float(p['x']),6),round(float(p['y']),6)]
    print(c['n'],how,c['xy'],it[0].get('address',{}).get('parcel') or it[0].get('title'))
  else: print(c['n'],'NONE')
# 수동 보정: 경희궁자이는 대표 지번이 홍파동 199, 메이플자이는 주소검색이 안 돼 단지 안 어린이집(잠원동 60-3) 좌표
for c in D['cx']:
  if c['n']=='경희궁자이': c['d']='홍파동'; c['jb']='199'; c['xy']=[126.963608,37.570697]
  if c['n']=='메이플자이' and 'xy' not in c: c['xy']=[127.013099,37.511582]
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','aptgame_data.json')
json.dump(D,open(out,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('저장',os.path.abspath(out))
