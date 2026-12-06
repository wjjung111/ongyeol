import json,collections
raw=json.load(open('raw.json',encoding='utf-8'))
C=[("서초구","래미안원베일리","래미안원베일리"),("서초구","아크로리버파크","아크로리버파크"),("서초구","반포자이","반포자이"),("서초구","래미안퍼스티지","래미안퍼스티지"),("서초구","메이플자이","메이플자이"),("서초구","래미안 리더스원","래미안리더스원"),("서초구","서초그랑자이","서초그랑자이"),
("강남구","래미안대치팰리스","래미안대치팰리스"),("강남구","도곡렉슬","도곡렉슬"),("강남구","은마","대치 은마"),("강남구","개포자이프레지던스","개포자이프레지던스"),("강남구","개포래미안포레스트","개포래미안포레스트"),("강남구","래미안블레스티지","래미안블레스티지"),("강남구","디에이치아너힐즈","디에이치아너힐즈"),("강남구","신현대9차","압구정 신현대9차"),("강남구","신현대11차","압구정 신현대11차"),("강남구","신현대12차","압구정 신현대12차"),("강남구","청담자이","청담자이"),
("송파구","잠실엘스","잠실엘스"),("송파구","리센츠","잠실 리센츠"),("송파구","트리지움","잠실 트리지움"),("송파구","파크리오","파크리오"),("송파구","헬리오시티","헬리오시티"),("송파구","주공아파트 5단지","잠실주공5단지"),
("강동구","올림픽파크포레온","올림픽파크포레온"),("강동구","고덕그라시움","고덕그라시움"),
("용산구","한남더힐","한남더힐"),("용산구","나인원한남","나인원한남"),("용산구","래미안첼리투스","래미안첼리투스"),("용산구","한가람","이촌 한가람"),
("성동구","트리마제","트리마제"),("성동구","아크로서울포레스트","아크로서울포레스트"),("성동구","갤러리아포레","갤러리아포레"),
("마포구","마포래미안푸르지오*","마포래미안푸르지오"),("마포구","더클래시","마포 더클래시"),
("종로구","경희궁자이*","경희궁자이"),("양천구","목동신시가지7","목동신시가지 7단지"),("동작구","아크로리버하임","아크로리버하임"),("영등포구","시범","여의도 시범")]
REG={"서초구":"gs","강남구":"gs","송파구":"sg","강동구":"sg"}
def match(x,c):
  gu,nm,_=c
  if x['gu']!=gu: return False
  return x['aptNm'].startswith(nm[:-1]) if nm.endswith('*') else x['aptNm']==nm
cx=[];qs=[]
for ci,c in enumerate(C):
  tr=[x for x in raw if not x.get('cdealType') and x.get('dealingGbn')!='직거래' and match(x,c)]
  if not tr: print('none',c);continue
  for x in tr:
    x['p']=int(x['dealAmount'].replace(',',''));x['a']=round(float(x['excluUseAr']),2);x['f']=int(x['floor'] or 0)
    x['dt']=f"{x['dealYear']}.{int(x['dealMonth']):02d}.{int(x['dealDay']):02d}"
  maxf=max(x['f'] for x in tr)
  idx=len(cx)
  cx.append({"n":c[2],"g":c[0],"d":tr[0]['umdNm'],"y":int(tr[0]['buildYear'] or 0),"h":maxf,"r":REG.get(c[0],"et")})
  ty=collections.defaultdict(list)
  for x in tr:
    if x['a']>=49: ty[round(x['a'])].append(x)
  keys=sorted(ty)
  for k in keys:
    g=sorted(ty[k],key=lambda x:x['dt'],reverse=True)
    q=g[0]
    others=[{"d":o['dt'],"f":o['f'],"p":o['p']} for o in g[1:7]]
    # hint: most recent trade of nearest other type
    alt=[kk for kk in keys if kk!=k]
    hint=None
    if alt:
      kk=min(alt,key=lambda z:abs(z-k)); h=max(ty[kk],key=lambda x:x['dt'])
      hint={"a":h['a'],"d":h['dt'],"f":h['f'],"p":h['p']}
    qs.append({"c":idx,"a":q['a'],"f":q['f'],"d":q['dt'],"p":q['p'],"dong":q.get('aptDong',''),"o":others,"n":len(g)-1,"h":hint})
print(len(cx),len(qs))
import statistics
print('price range',min(q['p'] for q in qs),max(q['p'] for q in qs))
json.dump({"cx":cx,"qs":qs},open('data.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
import os;print(os.path.getsize('data.json'))
