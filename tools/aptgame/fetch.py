import os, requests, json, sys, time, xml.etree.ElementTree as ET
KEY=os.environ["DATA_GO_KR_API_KEY"]  # data.go.kr 디코딩 키(옵시디언 API 키 모음)
URL="https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade"
GU={"11650":"서초구","11680":"강남구","11710":"송파구","11740":"강동구","11440":"마포구","11170":"용산구","11200":"성동구","11110":"종로구","11470":"양천구","11590":"동작구","11560":"영등포구"}
import datetime as _dt
_t=_dt.date.today();_n=int(os.environ.get("APTGAME_MONTHS","24"))
MONTHS=[f"{(_t.year*12+_t.month-1-k)//12}{(_t.year*12+_t.month-1-k)%12+1:02d}" for k in range(_n-1,-1,-1)]
out=[]
for cd,gu in GU.items():
  for ym in MONTHS:
    page=1
    while True:
      r=requests.get(URL,params={"serviceKey":KEY,"LAWD_CD":cd,"DEAL_YMD":ym,"numOfRows":1000,"pageNo":page},timeout=30)
      root=ET.fromstring(r.content)
      items=root.findall(".//item")
      for it in items:
        d={c.tag:(c.text or "").strip() for c in it}
        d["gu"]=gu
        out.append(d)
      tot=int(root.findtext(".//totalCount") or 0)
      if page*1000>=tot: break
      page+=1
    print(gu,ym,tot,file=sys.stderr)
json.dump(out,open(sys.argv[1],"w",encoding="utf-8"),ensure_ascii=False)
print(len(out))
