/*
 * Ongyeol — 건축물대장 조회 공용 모듈 (window.ArapBldrgst)
 *
 * 집합건물 앱(s3r86w8a.html) '1. 접수 · 대상물건'에서 건축물대장 PDF 없이
 * 주소 → (V-World PNU) → 국토부 건축HUB 표제부·총괄표제부·지역지구·전유부·전유공용면적을 받아
 * 건물 단위 칸(용도지역·주구조·주용도·사용승인일·단지규모·대지면적·연면적·층수·도로명주소·건물명)과
 * 호 단위 칸(동·층·호·전유면적·공용면적·주용도(전유부))을 채운다.
 * 조회 로직은 건축물대장.html과 같다(프록시 경유). 등기에서만 나오는 값(소유자·대지권·명세표 구조·층별면적)은 다루지 않는다.
 *
 * 사용: <script src="arap_bldrgst.js"></script> (React 로드 뒤). React 화면에는 ArapBldrgst.Panel 컴포넌트를 쓴다.
 *   <Panel S={S} C={C} ov={ov} multi={false} onApply={(fields,{onlyEmpty})=>...}/>
 * Copyright (c) 2026 정우진 감정평가사. All Rights Reserved.
 */
(function(){
'use strict';
var API_BASE='https://api.vworld.kr';
var KEY_STORAGE='exact-vworld-key';
var DEFAULT_VKEY='8D5CB15B-426D-3015-9680-618B587ACBCB';
var PROXY_BASE='https://ongyeol-proxy.woojin-apr.workers.dev';
function getKey(){try{return localStorage.getItem(KEY_STORAGE)||DEFAULT_VKEY;}catch(e){return DEFAULT_VKEY;}}

// ── 호출 (fetch → V-World만 JSONP 보조) ──
function tryFetch(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();});}
function tryJsonp(u){return new Promise(function(res,rej){
  var cb='__arapcb'+Math.floor(Math.random()*1e9),sc=document.createElement('script'),done=false;
  window[cb]=function(d){done=true;cl();res(d);};
  function cl(){delete window[cb];if(sc.parentNode)sc.parentNode.removeChild(sc);}
  sc.onerror=function(){if(!done){cl();rej(new Error('JSONP 실패'));}};
  setTimeout(function(){if(!done){cl();rej(new Error('JSONP 시간초과'));}},8000);
  sc.src=u+(u.indexOf('?')>=0?'&':'?')+'callback='+cb;document.head.appendChild(sc);});}
// V-World: fetch → JSONP, JSONP가 시간초과면 한 번 더. 프록시(건축물대장): arap_bldfetch.js가 일시 장애 자동 재시도·동시 호출 제한(2026-11-30)
function callApi(u){
  if(u.indexOf(API_BASE)===0)return tryFetch(u).catch(function(){return tryJsonp(u);}).catch(function(){return tryJsonp(u);});
  return window.ArapBldFetch?window.ArapBldFetch.json(u):tryFetch(u);
}

// ── 유틸 ──
function txt(v){return String(v==null?'':v).trim();}
function items(d){
  var b=d&&d.response&&d.response.body,h=d&&d.response&&d.response.header;
  if(h&&h.resultCode&&!/^0+$/.test(h.resultCode))throw new Error((h.resultMsg||'오류')+' ('+h.resultCode+')');
  var it=b&&b.items&&b.items.item;
  return it?(Array.isArray(it)?it:[it]):[];
}
// 주구조·주용도 + 기타(세부) — 같으면 한 번만, 세부가 주값으로 시작하면 세부만(「철근콘크리트구조(철근콘크리트구조)」→「철근콘크리트구조」,
// 「공동주택(공동주택(아파트))」→「공동주택(아파트)」, 2026-11-20 ON261117-1632 검수)
function joinPurps(main,etc){var a=txt(main),b=txt(etc);if(!b)return a;if(!a||b===a||b.indexOf(a)===0)return b;return a+'('+b+')';}
// 이미 저장된 「A(A)」「A(A(B))」 꼴을 서류에 찍기 전에 정리(맨 앞 낱말 하나만 봄 — 뒤의 지붕 등은 그대로)
function cleanPurps(v){var s=txt(v),m=s.match(/^([^()\s]+)\(/);if(!m)return s;var a=m[1],i=a.length,d=0,j=i;
  for(;j<s.length;j++){if(s[j]==='(')d++;else if(s[j]===')'){d--;if(!d)break;}}
  if(j>=s.length)return s;var inner=s.slice(i+1,j).trim(),rest=s.slice(j+1);
  return (inner===a||inner.indexOf(a+'(')===0)?inner+rest:s;}
function dot(v){var m=String(v||'').match(/(\d{4})\D?(\d{2})\D?(\d{2})/);return m?(m[1]+'.'+m[2]+'.'+m[3]):'';}
function numStr(v){var x=Number(v);if(v===''||v==null||isNaN(x))return'';return String(Number(x.toFixed(4)));}
function stripDong(s){return txt(s).replace(/^제/,'').replace(/동$/,'').trim();}
function stripHo(s){return txt(s).replace(/^제/,'').replace(/호$/,'').trim();}
function buildingNameOnly(s){return txt(s).replace(/\s*제?\s*\d+[A-Za-z가-힣]?\s*동\s*$/,'').replace(/\s+제?\s*[A-Za-z가-하]\s*동\s*$/,'').trim();}
function hoNum(s){var m=String(s||'').match(/\d+/);return m?Number(m[0]):0;}

function bldUrl(pnu,op,extra){
  var x=extra||{},qs='';
  ['pageNo','numOfRows','dongNm','hoNm'].forEach(function(k){if(x[k]!=null&&x[k]!=='')qs+='&'+k+'='+encodeURIComponent(x[k]);});
  return PROXY_BASE+'/bld?op='+op+'&pnu='+pnu+qs;
}
// 여러 페이지를 끝까지 받아 합친다(건축물대장.html과 동일)
async function fetchAll(pnu,op,extra){
  var out=[],page=1,rows=200,total=null,proxyOld=false;
  for(;page<=100;page++){
    var d=await callApi(bldUrl(pnu,op,Object.assign({pageNo:page,numOfRows:rows},extra||{})));
    var b=d&&d.response&&d.response.body||{};
    var it=items(d),gotPage=Number(b.pageNo);
    if(page>1&&!isNaN(gotPage)&&gotPage!==page){proxyOld=true;break;}
    out=out.concat(it);
    total=Number(b.totalCount);
    if(!it.length||isNaN(total)||!(total>out.length))break;
  }
  if(total==null||isNaN(total))total=out.length;
  return{items:out,total:total,truncated:total>out.length,proxyOld:proxyOld};
}

// ── V-World 주소 → PNU 후보 [{id,addr}] ──
async function vworldSearch(q,category){
  var su=API_BASE+'/req/search?service=search&request=search&version=2.0&size=10&page=1&query='+encodeURIComponent(q)
        +'&type=address&category='+category+'&format=json&errorformat=json&key='+getKey();
  var sd=await callApi(su),rp=sd&&sd.response;
  // V-World가 ERROR를 주면(일시 장애·키 한도) 「주소를 찾지 못했습니다」로 오해하지 않게 — 한 번 더, 그래도면 원인 표시
  if(rp&&rp.status==='ERROR'){await new Promise(function(r){setTimeout(r,800);});sd=await callApi(su);rp=sd&&sd.response;
    if(rp&&rp.status==='ERROR')throw new Error('V-World 주소 검색 오류 — 잠시 뒤 다시 조회하세요 ('+txt(rp.error&&(rp.error.text||rp.error.code))+')');}
  if(!rp||rp.status!=='OK'||!rp.result||!rp.result.items||!rp.result.items.length)return[];
  return rp.result.items;
}
function parcelCands(list,q){
  var seen={},cands=[];
  list.forEach(function(it){
    var id=String(it.id||'');if(!/^\d{19}$/.test(id)||seen[id])return;seen[id]=1;
    cands.push({id:id,addr:(it.address&&(it.address.parcel||it.address.road))||it.title||q});
  });
  return cands;
}
var SIDO=/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)/;
// 지번 주소인지 도로명 주소인지 대충 가른다 — '…로/길 숫자'가 있고 '동/리 숫자'가 없으면 도로명
function looksRoad(q){return /(로|길)\s*\d+/.test(q)&&!/[동리가]\s*\d+/.test(q);}
// 등기 지번주소(예: '서울특별시 서초구 방배동 1344, 1344-1, 1344-2' / '… 456 외 8필지')에서 첫 필지만
function firstParcel(s){return txt(s).split(/[,，]/)[0].replace(/\s*외\s*\d+\s*필지.*$/,'').replace(/번지/g,'').trim();}
// 등기 호 '902' ↔ 대장 '0902호' — 앞 0을 떼고 견준다
function hoKey(s){return stripHo(s).replace(/\s/g,'').replace(/^0+(?=\d)/,'');}
// 등기 호를 대장 호 목록에서 찾기 — 표기가 달라도 한 곳으로 좁혀지면 그 호(2026-12-05 「호까지 골라 줘야지」)
//   ① 그대로(앞 0 무시) ② 「제·호·층·띄어쓰기·-」 떼고 ③ 숫자만 ④ 마지막 숫자 묶음(대장 '9층902호') — 여럿이면 등기 층으로 좁힘
//   돌려줌: {ho, cands} — ho = 하나로 정해진 호(없으면 null), cands = 여럿이라 못 정한 후보(면적으로 가릴 대상)
function matchHo(list,want,floor){
  var w=hoKey(want);if(!w||!list||!list.length)return{ho:null,cands:[]};
  function loose(v){return txt(v).replace(/[\s\-_.]/g,'').replace(/^제/,'').replace(/제?\d+층/,'').replace(/제/g,'').replace(/호$/,'').replace(/^0+(?=\d)/,'').toUpperCase();}
  function digits(v){return txt(v).replace(/\D/g,'').replace(/^0+(?=\d)/,'');}
  function lastNum(v){var m=txt(v).match(/\d+/g);return m?m[m.length-1].replace(/^0+(?=\d)/,''):'';}
  var fl=txt(floor).replace(/층$/,''),under=/지/.test(fl)||/^[bB-]/.test(fl),fn=Number(fl.replace(/\D/g,''))||0;
  function byFloor(a){if(a.length<2||!fn)return a;var f=a.filter(function(x){return x.flrNo===fn&&(/지하/.test(x.flrGb)===under);});return f.length?f:a;}
  var tests=[function(x){return hoKey(x.hoNm)===w;},function(x){return loose(x.hoNm)===loose(want);},
    function(x){return digits(want)!==''&&digits(x.hoNm)===digits(want);},function(x){return lastNum(want)!==''&&lastNum(x.hoNm)===lastNum(want);}];
  var cands=[];
  for(var i=0;i<tests.length;i++){var hit=byFloor(list.filter(tests[i]));if(hit.length===1)return{ho:hit[0],cands:[]};if(hit.length>1&&!cands.length)cands=hit;}
  return{ho:null,cands:cands};
}
// 등기 인식 직후 자동 조회에 쓸 주소 차례 — 첫 필지, 그다음 같은 동의 나머지 필지(첫 필지가 대표지번이 아니어서 대장이 없을 때 차례로)
function autoAddrs(jibun,parcels){
  var first=firstParcel(jibun),out=[];if(!first)return out;out.push(first);
  var m=first.match(/^(.*?)\s*((?:산\s*)?\d+(?:-\d+)?)$/);if(!m||!m[1])return out;
  var seen={};seen[m[2].replace(/\s/g,'')]=1;
  (parcels||[]).forEach(function(p){var t=txt(p&&typeof p==='object'?p.jibun:p).replace(/번지/g,'').match(/((?:산\s*)?\d+(?:-\d+)?)\s*$/);if(!t)return;
    var k=t[1].replace(/\s/g,'');if(seen[k])return;seen[k]=1;out.push(m[1]+' '+k);});
  return out;
}
async function search(q){
  q=txt(q);if(!q)throw new Error('주소를 입력하세요');
  var cands;
  if(looksRoad(q)){
    var list=await vworldSearch(q,'road'),seen={};cands=[];
    for(var i=0;i<list.length;i++){
      var a=list[i].address||{},road=txt(a.road)||txt(list[i].title),parcel=txt(a.parcel);
      if(!parcel)continue;
      if(!SIDO.test(parcel)){var m=road.match(/^(\S+\s+\S+(?:구|군|시)(?:\s+\S+(?:구|군))?)\s/);if(m)parcel=m[1]+' '+parcel;}
      if(seen[parcel])continue;seen[parcel]=1;
      var pc=parcelCands(await vworldSearch(parcel,'parcel'),parcel);
      if(pc.length)cands=cands.concat([{id:pc[0].id,addr:road+' → '+pc[0].addr}]);
    }
  }else{
    cands=exactCands(parcelCands(await vworldSearch(q,'parcel'),q),q);
    if(!cands.length&&/(로|길)\s*\d+/.test(q)){var l2=await vworldSearch(q,'road');if(l2.length){var p2=txt((l2[0].address||{}).parcel);if(p2)cands=parcelCands(await vworldSearch(p2,'parcel'),p2);}}
  }
  if(!cands.length)throw new Error('주소를 찾지 못했습니다: '+q+' (시·구·동까지 쓰세요)');
  return cands;
}

// ── 여러 필지 단지: 관련지번 필지에 따로 등록된 동 표제부 합치기 (건축물대장.html과 같은 규칙, 2026-12-07) ──
// 예: 이촌동 404 한가람아파트 — 총괄표제부·201~203동은 404, 213동 등은 관련지번 409에 등록. 대표지번만 보면 213동이 없다.
var DONG_PNU={};   // '조회 PNU|동이름' → 그 동이 실제 등록된 PNU (호 목록·전유공용면적은 그 필지로 조회)
function atchPnus(pnu,atch){
  var seen={},out=[];seen[pnu]=1;
  (atch||[]).forEach(function(x){var b=Number(x.atchBun);if(!b)return;
    var p=(txt(x.atchSigunguCd)||pnu.slice(0,5))+(txt(x.atchBjdongCd)||pnu.slice(5,10))+(String(x.atchPlatGbCd)==='1'?'2':'1')
      +String(b).padStart(4,'0')+String(Number(x.atchJi)||0).padStart(4,'0');
    if(!/^\d{19}$/.test(p)||seen[p])return;seen[p]=1;out.push(p);});
  return out.slice(0,30);
}
function bldNameKey(s){return buildingNameOnly(s).replace(/\s/g,'');}
function sameComplex(t,recap,base){
  var up=txt(t.mgmUpBldrgstPk),pk=txt(recap&&recap.mgmBldrgstPk);
  if(up&&pk)return up===pk;
  var a=bldNameKey(recap&&recap.bldNm)||bldNameKey(base[0]&&base[0].bldNm),b=bldNameKey(t.bldNm);
  if(a&&b)return a===b||a.indexOf(b)>=0||b.indexOf(a)>=0;
  return true;
}
function titleKey(t){return txt(t.mgmBldrgstPk)||('d:'+txt(t.dongNm)+(/부속/.test(txt(t.mainAtchGbCdNm))?':a':''));}
function dongKey(t){return 'd:'+txt(t.dongNm)+(/부속/.test(txt(t.mainAtchGbCdNm))?':a':'');}
async function fetchAtch(pnu){
  try{var at=items(await callApi(bldUrl(pnu,'getBrAtchJibunInfo',{numOfRows:200})));
    return (at.length&&at[0].atchBun==null)?[]:at;}   // 구판 프록시(층별개요로 바꿔 옴)면 없음으로
  catch(e){return[];}
}
async function atchComplexTitles(ps,recap,base){
  var seen={};base.forEach(function(t){seen[titleKey(t)]=1;seen[dongKey(t)]=1;});
  var got=await Promise.all(ps.map(function(p){
    return callApi(bldUrl(p,'getBrTitleInfo',{numOfRows:200})).then(function(d){
      var ts=items(d).filter(function(t){if(seen[titleKey(t)]||seen[dongKey(t)])return false;if(!sameComplex(t,recap,base))return false;seen[titleKey(t)]=1;seen[dongKey(t)]=1;return true;});
      ts.forEach(function(t){t._pnu=p;});return ts;
    }).catch(function(e){console.error('관련지번 표제부',p,e);return[];});
  }));
  return [].concat.apply([],got);
}
function dongPnu(pnu,dong){return DONG_PNU[pnu+'|'+txt(dong)]||pnu;}
function pnuJibun(p){var b=Number(p.slice(11,15)),j=Number(p.slice(15,19));return (p.charAt(10)==='2'?'산':'')+b+(j?'-'+j:'');}

// ── 부속지번(관련지번)으로 조회해도 대표지번(총괄표제부 지번)을 찾아 단지 전체를 받는다 (2026-12-07) ──
//  ① 이 필지 대장의 관련지번 가운데 총괄표제부가 있는 필지  ② 없으면(대장이 아예 없거나 관련지번을 못 받음) 주변 필지 대장의 관련지번에 이 지번이 있는지
var MAIN_CACHE={};
var ATCH_SKIP=/(도|구|천|제|철|수|유|양)$/;   // 도로·구거·하천 등 — 건물 대표지번일 리 없는 지목
function atchHas(list,pnu){
  var bj=pnu.slice(5,10),san=pnu.charAt(10)==='2',bun=Number(pnu.slice(11,15)),ji=Number(pnu.slice(15,19));
  return list.some(function(x){return Number(x.atchBun)===bun&&Number(x.atchJi||0)===ji&&(String(x.atchPlatGbCd)==='1')===san&&(!txt(x.atchBjdongCd)||txt(x.atchBjdongCd)===bj);});
}
function vwFeatures(d){var fc=d&&d.response&&d.response.result&&d.response.result.featureCollection;return (fc&&fc.features)||[];}
function geomBox(g){var b=[Infinity,Infinity,-Infinity,-Infinity];
  (function walk(c){if(typeof c[0]==='number'){b[0]=Math.min(b[0],c[0]);b[1]=Math.min(b[1],c[1]);b[2]=Math.max(b[2],c[0]);b[3]=Math.max(b[3],c[1]);}else c.forEach(walk);})(g.coordinates);return b;}
async function findMainNear(pnu){
  var base=API_BASE+'/req/data?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&version=2.0&key='+getKey()
    +'&domain='+encodeURIComponent(location.origin)+'&format=json&errorformat=json&crs=EPSG:4326';
  var vw=function(u){return tryFetch(u).catch(function(){return tryJsonp(u);});};
  var me=vwFeatures(await vw(base+'&size=1&page=1&geometry=true&attribute=false&attrFilter=pnu:=:'+pnu))[0];
  if(!me||!me.geometry)return null;
  var b=geomBox(me.geometry),m=0.001;
  var fs=vwFeatures(await vw(base+'&size=1000&page=1&geometry=false&attribute=true&geomFilter='+encodeURIComponent('BOX('+(b[0]-m)+','+(b[1]-m)+','+(b[2]+m)+','+(b[3]+m)+')')));
  var bun=Number(pnu.slice(11,15)),bj=pnu.slice(5,10),seen={};seen[pnu]=1;
  var cands=fs.map(function(f){var p=f.properties||{};return {pnu:txt(p.pnu),jibun:txt(p.jibun),addr:txt(p.addr)};})
    .filter(function(c){if(!/^\d{19}$/.test(c.pnu)||seen[c.pnu])return false;seen[c.pnu]=1;return !ATCH_SKIP.test(c.jibun.replace(/\s/g,''));})
    .sort(function(x,y){return ((x.pnu.slice(5,10)===bj?0:1)-(y.pnu.slice(5,10)===bj?0:1))
      ||(Math.abs(Number(x.pnu.slice(11,15))-bun)-Math.abs(Number(y.pnu.slice(11,15))-bun))||(Number(x.pnu.slice(15,19))-Number(y.pnu.slice(15,19)));})
    .slice(0,48);
  for(var i=0;i<cands.length;i+=8){
    var got=await Promise.all(cands.slice(i,i+8).map(function(c){return fetchAtch(c.pnu).then(function(at){return atchHas(at,pnu)?c:null;});}));
    var hit=got.filter(Boolean)[0];if(hit)return hit;
  }
  return null;
}
async function findMainCore(pnu,titles){
  var ps=atchPnus(pnu,await fetchAtch(pnu));
  if(ps.length){
    var rs=await Promise.all(ps.map(function(p){
      return callApi(bldUrl(p,'getBrRecapTitleInfo',{numOfRows:50})).then(function(d){var r=items(d);
        return (r.length&&r[0].flrNo==null&&(!titles.length||titles.some(function(t){return sameComplex(t,r[0],[]);})))?{pnu:p,addr:txt(r[0].platPlc).replace(/번지/g,'').trim()}:null;}).catch(function(){return null;});}));
    var hit=rs.filter(Boolean)[0];if(hit)return hit;
  }
  var jiphap=titles.some(function(t){return /집합/.test(txt(t.regstrGbCdNm)+' '+txt(t.regstrKindCdNm));});
  if(!titles.length||(jiphap&&!ps.length&&titles.some(function(t){return Number(t.bylotCnt)>0;})))return findMainNear(pnu);
  return null;
}
function findMain(pnu,titles){
  if(!MAIN_CACHE[pnu])MAIN_CACHE[pnu]=findMainCore(pnu,titles).catch(function(e){console.error('대표지번 찾기',e);delete MAIN_CACHE[pnu];return null;});
  return MAIN_CACHE[pnu];
}
// 지번을 끝까지 정확히 쓴 조회(「이촌동 404」)면 404-1·404-2 같은 비슷한 후보는 뺀다 — 정확히 같은 필지가 있을 때만
function exactCands(cands,q){
  var m=txt(q).replace(/번지/g,'').match(/((?:산\s*)?\d+(?:-\d+)?)\s*$/);if(!m||cands.length<2)return cands;
  var w=m[1].replace(/\s/g,''),ex=cands.filter(function(c){return pnuJibun(c.id)===w;});
  return ex.length?ex:cands;
}

// ── 건축물대장 로드: 표제부·총괄표제부·지역지구 ──
async function load(pnu,addr,opt){
  opt=opt||{};
  var res=await Promise.all([
    callApi(bldUrl(pnu,'getBrTitleInfo',{numOfRows:200})),
    callApi(bldUrl(pnu,'getBrRecapTitleInfo',{numOfRows:50})).catch(function(){return null;}),
    callApi(bldUrl(pnu,'getBrJijiguInfo',{numOfRows:200})).catch(function(){return null;})
  ]);
  var titles=items(res[0]);
  var recap=res[1]?items(res[1]):[];
  var jijigu=res[2]?items(res[2]):[];
  // 총괄표제부가 없는 필지 → 단지의 부속지번일 수 있다: 대표지번을 찾아 그쪽으로 받는다(동·호 조회는 이 필지 번호로 불러도 되게 이어 둠)
  if(!recap.length&&!opt.noMain){
    var mainHit=await findMain(pnu,titles);
    if(mainHit){
      var stM=await load(mainHit.pnu,mainHit.addr||addr,{noMain:true}).catch(function(){return null;});
      if(stM&&(!titles.length||stM.recap)){
        stM.titles.forEach(function(t){var k=pnu+'|'+txt(t.dongNm);if(t._pnu&&t._pnu!==pnu&&!DONG_PNU[k]&&!titles.some(function(x){return txt(x.dongNm)===txt(t.dongNm);}))DONG_PNU[k]=t._pnu;});
        stM.via=pnu;return stM;
      }
    }
  }
  if(!titles.length){
    var bun=pnu.slice(11,15),ji=pnu.slice(15,19);
    throw new Error('이 지번의 건축물대장(표제부)이 없습니다. 조회 주소: '+addr+' (지번 '+String(Number(bun))+(Number(ji)?'-'+Number(ji):'')+'). 여러 필지 단지는 대표 지번(총괄표제부 지번)으로 다시 조회하세요.');
  }
  titles.forEach(function(t){t._pnu=pnu;});
  var parcels=[pnu];
  if(recap.length){var aps=atchPnus(pnu,await fetchAtch(pnu));parcels=parcels.concat(aps);titles=titles.concat(await atchComplexTitles(aps,recap[0],titles));}
  titles.forEach(function(t){var d=txt(t.dongNm);if(t._pnu!==pnu&&!DONG_PNU[pnu+'|'+d]&&!titles.some(function(x){return x._pnu===pnu&&txt(x.dongNm)===d;}))DONG_PNU[pnu+'|'+d]=t._pnu;});
  // 주건축물 먼저, 동 이름 순
  titles.sort(function(a,b){var ma=/부속/.test(txt(a.mainAtchGbCdNm))?1:0,mb=/부속/.test(txt(b.mainAtchGbCdNm))?1:0;if(ma!==mb)return ma-mb;return hoNum(a.dongNm)-hoNum(b.dongNm)||txt(a.dongNm).localeCompare(txt(b.dongNm));});
  var seen={},dongs=[];
  titles.forEach(function(t){if(/부속/.test(txt(t.mainAtchGbCdNm)))return;var d=txt(t.dongNm);if(seen[d])return;seen[d]=1;dongs.push(d);});
  if(!dongs.length)dongs=[txt(titles[0].dongNm)];
  var isJiphap=titles.some(function(t){return /집합/.test(txt(t.regstrGbCdNm)+' '+txt(t.regstrKindCdNm));});
  return{pnu:pnu,addr:addr,titles:titles,recap:recap[0]||null,jijigu:jijigu,dongs:dongs,isJiphap:isJiphap,parcels:parcels};
}
function titleOf(st,dong){
  var t=st.titles.find(function(x){return txt(x.dongNm)===txt(dong)&&!/부속/.test(txt(x.mainAtchGbCdNm));});
  return t||st.titles.find(function(x){return txt(x.dongNm)===txt(dong);})||st.titles[0];
}
// 건물 단위 칸 — 앱 ov 키 그대로
function buildingFields(st,dong){
  var t=titleOf(st,dong)||{},r=st.recap||{};
  function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i;});}
  var jj=uniq(st.jijigu.filter(function(x){return /지역/.test(txt(x.jijiguGbCdNm));}).map(function(x){return txt(x.jijiguCdNm);}));
  if(jj.length>1)jj=jj.filter(function(v){return !/^(도시|관리|농림|자연환경보전)지역$/.test(v);});   // 큰 분류는 세부 용도지역이 있으면 뺀다
  var strct=joinPurps(t.strctCdNm,t.etcStrct);
  var roof=txt(t.etcRoof)||txt(t.roofCdNm);
  if(roof&&!/지붕|슬래브|슬라브/.test(roof))roof+='지붕';
  var plat=txt(r.platPlc)||txt(t.platPlc)||st.addr||'';
  plat=plat.replace(/번지/g,'').replace(/\s+/g,' ').trim();
  // 공동주택은 세대수, 오피스텔 등은 호수로 공표된다. 부속건축물·중복 표제부 제외.
  var mainCnt=Number(r.mainBldCnt)||0,hhld=Number(r.hhldCnt)||Number(r.hoCnt)||0;
  var seenTitles=Object.create(null),mainTitles=st.titles.filter(function(x){
    if(/부속/.test(txt(x.mainAtchGbCdNm)))return false;
    var key=txt(x.mgmBldrgstPk)||txt(x.dongNm);
    if(seenTitles[key])return false;seenTitles[key]=true;return true;
  });
  if(!mainCnt)mainCnt=mainTitles.length;
  if(!hhld)mainTitles.forEach(function(x){hhld+=Number(x.hhldCnt)||Number(x.hoCnt)||0;});
  var landArea=numStr(r.platArea)||numStr(t.platArea);
  return{
    jibun:plat,
    road:txt(r.newPlatPlc)||txt(t.newPlatPlc),
    buildingName:buildingNameOnly(txt(r.bldNm)||txt(t.bldNm)),
    zoning:jj.join(', '),
    structure:(strct+(roof?' '+roof:'')).trim(),
    mainUse:joinPurps(t.mainPurpsCdNm,t.etcPurps)||joinPurps(r.mainPurpsCdNm,r.etcPurps),
    approvalDate:dot(t.useAprDay)||dot(r.useAprDay),
    complexScale:(mainCnt&&hhld)?(mainCnt+'/'+hhld):'',
    landAreaTotal:landArea,
    totalFloorArea:numStr(t.totArea),
    floors:(txt(t.grndFlrCnt)||txt(t.ugrndFlrCnt))?((txt(t.grndFlrCnt)||'0')+'/'+(txt(t.ugrndFlrCnt)||'0')):'',
    // 승강기 유무(요항표 설비 문장, 감정평가표 설비 칸) — 표제부 승용 + 비상용 대수. 층수가 안 잡힌 대장(표제부 없음)은 건드리지 않음(2026-12-21)
    elev:(txt(t.grndFlrCnt)||txt(t.ugrndFlrCnt))?(((Number(t.rideUseElvtCnt)||0)+(Number(t.emgenUseElvtCnt)||0))>0?'y':'none'):''
  };
}
// 주소·동 → 승강기 유무('y' / 'none' / '' = 알 수 없음). 주소가 한 곳으로 안 좁혀지거나 동을 못 정하면 ''(추정하지 않음)
async function elevBackfill(addr,dong){
  var c=await search(addr);if(c.length!==1)return '';
  var b=await load(c[0].id,c[0].addr),want=stripDong(dong);
  var d=b.dongs.find(function(x){return stripDong(x)===want;});
  if(d==null){if(b.dongs.length!==1)return '';d=b.dongs[0];}
  return buildingFields(b,d).elev||'';
}
// 동의 호 목록(전유부) [{hoNm,flrNo,flrGb,purps}]
async function hoList(pnu,dong){
  var r=await fetchAll(dongPnu(pnu,dong),'getBrExposInfo',{dongNm:dong});
  var seen={},list=[];
  r.items.forEach(function(x){
    if(dong&&txt(x.dongNm)!==dong)return;
    var h=txt(x.hoNm);if(!h||seen[h])return;seen[h]=1;
    list.push({hoNm:h,flrNo:Number(x.flrNo)||0,flrGb:txt(x.flrGbCdNm),purps:joinPurps(x.mainPurpsCdNm,x.etcPurps)});
  });
  list.sort(function(a,b){return (a.flrGb>b.flrGb?1:a.flrGb<b.flrGb?-1:0)||(a.flrNo-b.flrNo)||(hoNum(a.hoNm)-hoNum(b.hoNm))||a.hoNm.localeCompare(b.hoNm);});
  return{list:list,truncated:r.truncated,total:r.total,got:r.items.length,proxyOld:r.proxyOld};
}
// 호 하나의 전유·공용 → 앱 ov 키
async function unitFields(pnu,dong,ho){
  var r=await fetchAll(dongPnu(pnu,dong),'getBrExposPubuseAreaInfo',{dongNm:dong,hoNm:ho});
  var rows=r.items.filter(function(x){return (!dong||txt(x.dongNm)===dong)&&txt(x.hoNm)===ho;});
  if(!rows.length)throw new Error('이 호의 전유공용면적 행이 없습니다.'+(r.proxyOld?' (프록시가 구버전 — 문서/클라우드플레어_프록시_설정.md 재배포)':''));
  var expos=0,pub=0,ex=null;
  rows.forEach(function(x){var a=Number(x.area)||0;if(/전유/.test(txt(x.exposPubuseGbCdNm))){expos+=a;if(!ex&&!/부속/.test(txt(x.mainAtchGbCdNm)))ex=x;}else pub+=a;});
  if(!ex)ex=rows.find(function(x){return /전유/.test(txt(x.exposPubuseGbCdNm));})||rows[0];
  var flrNo=txt(ex.flrNo)!==''?String(Number(ex.flrNo)):txt(ex.flrNoNm).replace(/층$/,'');
  if(/지하/.test(txt(ex.flrGbCdNm))&&flrNo&&!/지/.test(flrNo))flrNo='지'+flrNo;
  var purps=txt(ex.mainPurpsCdNm)||joinPurps(ex.mainPurpsCdNm,ex.etcPurps);
  return{dong:stripDong(txt(ex.dongNm)||dong),floor:flrNo,ho:stripHo(ho),area:numStr(expos),commonArea:numStr(pub),mainUseJeonyu:purps,
    _sum:{dong:txt(ex.dongNm)||dong,ho:ho,expos:Number(expos.toFixed(4)),pub:Number(pub.toFixed(4)),rows:rows.length}};
}

// ── React 패널 ──
// props: S,C(앱 스타일), ov(현재 값 — 동·호 선택에 사용), multi(여러호수: 호 고르면 표에 추가), onApply(fields,{onlyEmpty,kind:'building'|'unit'})
function Panel(props){
  var R=window.React,h=R.createElement,useState=R.useState,useRef=R.useRef;
  var S=props.S||{},C=props.C||{},ov=props.ov||{};
  var st=useState(''),q=st[0],setQ=st[1];
  var st2=useState(''),msg=st2[0],setMsg=st2[1];
  var st3=useState(''),err=st3[0],setErr=st3[1];
  var st4=useState(false),busy=st4[0],setBusy=st4[1];
  var st5=useState(null),cands=st5[0],setCands=st5[1];
  var st6=useState(null),bld=st6[0],setBld=st6[1];         // load() 결과
  var st7=useState(''),dong=st7[0],setDong=st7[1];
  var st8=useState([]),hos=st8[0],setHos=st8[1];
  var st9=useState(''),ho=st9[0],setHo=st9[1];
  var st10=useState(false),onlyEmpty=st10[0],setOnlyEmpty=st10[1];
  var st11=useState(''),hoMsg=st11[0],setHoMsg=st11[1];
  // 기본은 덮어쓰기(2026-10-14 사용자 결정 — 다른 건을 복사해 쓸 때 옛 값이 남지 않게). 체크하면 빈칸만
  var lastUnit=useRef(null);   // 마지막으로 채운 호 값 — 체크 해제 때 덮어쓰기 재적용용
  var st12=useState(false),needDong=st12[0],setNeedDong=st12[1];   // 자동 조회에서 등기의 동을 대장에서 못 찾음 → 사용자가 동을 고를 때까지 건물 칸을 채우지 않는다
  var autoCtx=useRef(null);    // 등기 인식 직후 자동 조회 중이면 그 인식값({dong,ho,area,units}) — 직접 🔍 조회하면 비움
  var autoSeen=useRef(0);
  // 등기 인식 직후(props.auto.n이 바뀜) 등기 주소로 바로 조회 → 동·호까지 채움 (2026-12-05)
  R.useEffect(function(){var a=props.auto;if(!a||!a.n||a.n===autoSeen.current)return;autoSeen.current=a.n;runAuto(a);},[props.auto&&props.auto.n]);
  // 승강기 유무 뒤늦게 채우기(2026-12-21) — 승강기 칸이 생기기 전에 대장을 받아 둔 건(ov.elev 빈칸, 층수는 있음)은 다시 조회하지 않으면
  //   기본 「있음」으로 찍혔다. 그런 건을 열면 표제부 승강기 대수만 조용히 받아 빈칸일 때만 채운다(화면에서 고른 값은 그대로).
  var ovRef=useRef(ov);ovRef.current=ov;
  var elevTried=useRef({});
  var elevKey=(!txt(ov.elev)&&txt(ov.jibun)&&txt(ov.floors))?(txt(ov.jibun)+'|'+txt(ov.dong)):'';
  R.useEffect(function(){
    if(!elevKey||elevTried.current[elevKey])return;
    var tm=setTimeout(function(){
      if(elevTried.current[elevKey])return;elevTried.current[elevKey]=1;
      elevBackfill(firstParcel(ovRef.current.jibun),ovRef.current.dong).then(function(v){
        var o=ovRef.current;
        if(!v||txt(o.elev)||(txt(o.jibun)+'|'+txt(o.dong))!==elevKey||!props.onApply)return;
        props.onApply({elev:v},{onlyEmpty:true,kind:'bld'});
      }).catch(function(e){console.warn('승강기 유무 자동 확인 실패',e&&e.message||e);});
    },1500);
    return function(){clearTimeout(tm);};
  },[elevKey]);
  async function runAuto(a){
    var list=(a.addrs||[]).filter(Boolean).slice(0,6);if(!list.length)return;
    setErr('');setCands(null);setBld(null);setHos([]);setHo('');setHoMsg('');setNeedDong(false);setQ(list[0]);
    autoCtx.current=a;setBusy(true);
    var lastErr=null;
    try{
      for(var i=0;i<list.length;i++){
        setMsg('등기 주소로 건축물대장 자동 조회 중… '+list[i]);
        try{
          var c=await search(list[i]);
          if(c.length!==1){
            if(i>0)continue;
            setCands(c);setMsg('등기 주소와 같은 지번이 '+c.length+'곳에 있습니다 — 아래에서 고르세요.');return;
          }
          await pickCore(c[0]);setQ(list[i]);return;
        }catch(e){lastErr=e;}
      }
      console.error('건축물대장 자동 조회',lastErr);
      setMsg('');setErr('등기 주소로 건축물대장을 자동으로 불러오지 못했습니다 — 주소를 고쳐 「🔍 조회」를 눌러 주세요. ('+(lastErr&&lastErr.message||lastErr)+')');
    }finally{setBusy(false);}
  }

  var opts={onlyEmpty:onlyEmpty};
  function fail(e){console.error('건축물대장',e);setErr('실패: '+(e&&e.message||e));}
  async function doSearch(){
    autoCtx.current=null;setNeedDong(false);
    setErr('');setMsg('');setCands(null);setBld(null);setHos([]);setHo('');setHoMsg('');
    setBusy(true);
    try{
      setMsg('주소 확인 중… '+q);
      var c=await search(q);
      if(c.length===1)await pick(c[0]);
      else{setCands(c);setMsg('같은 지번이 '+c.length+'곳에 있습니다 — 아래에서 고르세요.');}
    }catch(e){fail(e);setMsg('');}finally{setBusy(false);}
  }
  async function pick(c){
    setCands(null);setBusy(true);setErr('');
    try{await pickCore(c);}catch(e){fail(e);setMsg('');}finally{setBusy(false);}
  }
  async function pickCore(c){
    var a=autoCtx.current;
    setMsg('건축물대장 조회 중… ('+c.addr+')');
    var b=await load(c.id,c.addr);
    setBld(b);
    // 등기에서 읽은 동이 있으면 그 동을 미리 고른다
    var want=stripDong(a?a.dong:ov.dong),d0=b.dongs.find(function(d){return stripDong(d)===want&&want!=='';});
    setMsg('✅ '+(a?'등기 주소로 자동 조회 — ':'')+c.addr+' · 동 '+b.dongs.length+'개'+(b.isJiphap?'':' · 집합건물 대장이 아닙니다(호 목록 없음)'));
    // 자동 조회인데 동이 여러 개고 등기의 동을 못 찾으면 엉뚱한 동 값으로 채우지 않는다
    if(a&&d0==null&&b.dongs.length>1&&b.isJiphap&&!props.multi&&txt(a.ho)){
      // 등기의 호가 한 동에만 있으면 그 동으로(동 표기가 다른 다세대 등)
      setHoMsg('등기의 동을 대장에서 못 찾아 호('+stripHo(a.ho)+')가 있는 동을 찾는 중…');
      var found=[];
      for(var di=0;di<b.dongs.length&&di<40;di++){try{var rl=await hoList(b.pnu,b.dongs[di]);if(matchHo(rl.list,a.ho,a.floor).ho)found.push(b.dongs[di]);}catch(e){}}
      if(found.length===1)d0=found[0];
    }
    if(a&&d0==null&&b.dongs.length>1){
      setNeedDong(true);setDong('');setHos([]);setHo('');
      setHoMsg('⚠ '+(want?'등기의 동('+want+')을 대장에서 찾지 못했습니다':'대장에 동이 여러 개입니다')+' — 동을 고르면 채웁니다');
      return;
    }
    if(d0==null)d0=b.dongs[0];
    await chooseDong(b,d0);
  }
  async function chooseDong(b,d){
    var a=autoCtx.current;
    setNeedDong(false);
    setDong(d);setHos([]);setHo('');setHoMsg('');lastUnit.current=null;
    var bf=buildingFields(b,d);
    if(a&&props.multi)delete bf.jibun;   // 여러 호수는 지번주소도 덮어쓰므로, 자동 조회 땐 등기에서 읽은 지번주소를 지킨다
    props.onApply&&props.onApply(bf,Object.assign({kind:'building'},opts));
    if(!b.isJiphap)return;
    if(a&&props.multi){await autoUnits(b,d,a);return;}
    try{
      setHoMsg('호 목록 불러오는 중…');
      var r=await hoList(b.pnu,d);
      setHos(r.list);
      setHoMsg(r.list.length?(r.list.length+'호'+(r.truncated?' ⚠ 일부만 받음('+r.got+'/'+r.total+')'+(r.proxyOld?' — 프록시 구버전':''):'')):'이 동의 호 목록(전유부)이 없습니다.');
      // 등기에서 읽은 호가 목록에 있으면 미리 고르되, 채우기는 사용자가 확인하도록 버튼/선택으로
      var want=hoKey(a?a.ho:ov.ho);
      if(want&&!props.multi){
        var h0=a?await findHo(b,d,r.list,a.ho,a.floor,a.area):r.list.find(function(x){return hoKey(x.hoNm)===want;});
        if(h0){setHo(h0.hoNm);await chooseHo(b,d,h0.hoNm,a);}
        else if(a)setHoMsg('⚠ 등기의 호('+want+')를 대장 호 목록('+r.list.length+'호)에서 찾지 못했습니다 — 대장에 그 호가 없거나 표기가 전혀 다릅니다. 목록에서 골라 주세요');}
    }catch(e){console.error('호 목록',e);setHoMsg('호 목록 조회 실패: '+e.message);}
  }
  // 자동 조회용 호 찾기 — 표기로 못 정하면(후보 여럿, 또는 표기가 전혀 달라 같은 층 호들) 등기 전유면적과 같은 호 하나를 고른다
  async function findHo(b,d,list,ho,floor,area){
    var m=matchHo(list,ho,floor);if(m.ho)return m.ho;
    var n=parseFloat(String(area==null?'':area).replace(/,/g,''));if(isNaN(n)||!(n>0))return null;
    var cands=m.cands;
    if(!cands.length){var fl=txt(floor).replace(/층$/,''),fn=Number(fl.replace(/\D/g,''))||0,under=/지/.test(fl);
      if(fn)cands=list.filter(function(x){return x.flrNo===fn&&(/지하/.test(x.flrGb)===under);});}
    if(!cands.length||cands.length>12)return null;
    var same=[];
    for(var i=0;i<cands.length;i++){try{setHoMsg('등기 전유면적('+n+'㎡)과 같은 호 찾는 중… '+cands[i].hoNm);var f=await unitFields(b.pnu,d,cands[i].hoNm);if(Math.abs(f._sum.expos-n)<=0.005)same.push(cands[i]);}catch(e){}}
    return same.length===1?same[0]:null;
  }
  // 등기 전유면적과 대장 전유면적이 다르면 알려 줄 문구(같으면 '')
  function areaDiff(regArea,expos){var n=parseFloat(String(regArea==null?'':regArea).replace(/,/g,''));return (!isNaN(n)&&n>0&&Math.abs(n-expos)>0.005)?n:null;}
  async function chooseHo(b,d,hn,a){
    setHo(hn);if(!hn)return;
    setBusy(true);
    try{
      setHoMsg('전유·공용 면적 조회 중… '+(d?d+' ':'')+hn);
      var f=await unitFields(b.pnu,d,hn);
      var sum=f._sum;delete f._sum;
      // 자동 조회: 동·호 표기는 등기에서 읽은 그대로 둔다(대장 '0902호' → 등기 '902')
      if(a){if(txt(a.dong))f.dong=stripDong(a.dong);if(txt(a.ho))f.ho=stripHo(a.ho);}
      lastUnit.current=f;
      props.onApply&&props.onApply(f,Object.assign({kind:'unit'},opts));
      var df=a?areaDiff(a.area,sum.expos):null;
      setHoMsg('✅ '+(a&&txt(a.ho)&&hoKey(a.ho)!==hoKey(hn)?'등기 호 '+stripHo(a.ho)+' → 대장 「'+hn+'」로 맞춤 · ':'')+(sum.dong?sum.dong+' ':'')+sum.ho+' · 전유 '+sum.expos+'㎡ · 공용 '+sum.pub+'㎡'+(props.multi?' → 상세물건정보 표에 넣었습니다':' → 칸에 채웠습니다')
        +(df!=null?' ⚠ 등기 전유면적 '+df+'㎡와 다릅니다 — 대장 값으로 채웠으니 확인하세요':''));
    }catch(e){console.error('호 상세',e);setHoMsg('실패: '+e.message);}finally{setBusy(false);}
  }
  // 여러 호수 자동 조회 — 등기에서 읽은 호마다 대장 전유·공용 면적을 표의 같은 동·호 줄에 채운다
  async function autoUnits(b,d,a){
    var us=(a.units||[]).filter(function(u){return u&&txt(u.ho);}).slice(0,60);
    if(!us.length){try{var r0=await hoList(b.pnu,d);setHos(r0.list);setHoMsg(r0.list.length?r0.list.length+'호':'이 동의 호 목록(전유부)이 없습니다.');}catch(e){setHoMsg('호 목록 조회 실패: '+e.message);}return;}
    var cache={},ok=0,miss=[],diff=[];
    for(var i=0;i<us.length;i++){
      var u=us[i],label=(txt(u.dong)?stripDong(u.dong)+'동 ':'')+stripHo(u.ho)+'호';
      setHoMsg('등기 호 '+us.length+'개 대장 면적 조회 중… ('+(i+1)+'/'+us.length+') '+label);
      try{
        var wd=stripDong(u.dong),dn=b.dongs.find(function(x){return stripDong(x)===wd&&wd!=='';});
        if(dn==null&&b.dongs.length===1)dn=b.dongs[0];
        if(dn==null){miss.push(label);continue;}
        if(!cache[dn])cache[dn]=(await hoList(b.pnu,dn)).list;
        var h0=await findHo(b,dn,cache[dn],u.ho,u.floor,u.area);
        if(!h0){miss.push(label);continue;}
        var f=await unitFields(b.pnu,dn,h0.hoNm),sum=f._sum;delete f._sum;
        f.dong=txt(u.dong);f.ho=txt(u.ho);   // 표의 같은 동·호 줄을 찾도록 등기 표기 그대로
        if(areaDiff(u.area,sum.expos)!=null)diff.push(label+'(등기 '+areaDiff(u.area,sum.expos)+' → 대장 '+sum.expos+')');
        props.onApply&&props.onApply(f,Object.assign({kind:'unit'},opts));ok++;
      }catch(e){console.error('호 자동 조회',label,e);miss.push(label);}
    }
    if(cache[d])setHos(cache[d]);else{try{setHos((await hoList(b.pnu,d)).list);}catch(e){}}
    setHoMsg((ok?'✅ 등기 호 '+ok+'개 대장 면적을 표에 채웠습니다':'')
      +(miss.length?' ⚠ 대장에서 못 찾은 호: '+miss.join(', ')+' — 직접 고르세요':'')
      +(diff.length?' ⚠ 등기 전유면적과 다름: '+diff.join(', '):''));
  }
  // '빈칸만 채우기'를 바꾸면 이미 조회한 건물·호 값을 새 규칙으로 다시 적용(끄면 대장 값으로 덮어씀)
  function toggleOnlyEmpty(v){
    setOnlyEmpty(v);
    if(!bld||!props.onApply)return;
    props.onApply(buildingFields(bld,dong),{kind:'building',onlyEmpty:v});
    if(lastUnit.current)props.onApply(Object.assign({},lastUnit.current),{kind:'unit',onlyEmpty:v});
  }
  var inp=Object.assign({},S.inp||{});
  var btn=Object.assign({},S.btn||{},{background:C.acc||'#2563eb',color:'#fff'});
  var gh=Object.assign({},S.btn||{},{background:'#fff',color:C.acc||'#2563eb',border:'1px solid '+(C.acc||'#2563eb'),padding:'4px 10px',fontSize:11});
  var hint={fontSize:11,color:'#64748b'};
  return h('div',{style:Object.assign({},S.card||{},{background:'#f0fdf4',border:'1px solid #bbf7d0'})},
    h('div',{style:S.h2||{}},'🏢 건축물대장 불러오기 ',h('span',{style:{fontSize:11,fontWeight:400,color:'#64748b'}},'(등기를 인식하면 등기 주소로 자동 조회 · 직접 조회도 가능 — 대장 값으로 칸을 덮어씁니다. 지번주소는 등기 값 유지)')),
    h('div',{style:{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',marginBottom:6}},
      h('span',{style:Object.assign({},S.lbl||{},{minWidth:70})},'주소'),
      h('input',{style:Object.assign({},inp,{flex:1,minWidth:260}),value:q,onChange:function(e){setQ(e.target.value);},placeholder:'조회할 지번주소 또는 도로명주소를 입력하세요',onKeyDown:function(e){if(e.key==='Enter'&&!busy)doSearch();}}),
      h('button',{style:Object.assign({},btn,busy?{background:'#94a3b8'}:{}),disabled:busy,onClick:doSearch},busy?'조회 중…':'🔍 조회'),
      h('label',{style:Object.assign({},hint,{display:'inline-flex',alignItems:'center',gap:4,cursor:'pointer'})},
        h('input',{type:'checkbox',checked:onlyEmpty,onChange:function(e){toggleOnlyEmpty(e.target.checked);}}),'빈칸만 채우기'),
      h('span',{style:hint},'(켜면 비어 있는 칸만 채움)')),
    msg?h('div',{style:{fontSize:12,color:'#166534',fontWeight:600,marginBottom:4}},msg):null,
    err?h('div',{style:{padding:'6px 10px',background:'#fef2f2',border:'1px solid #fecaca',borderRadius:4,color:'#dc2626',fontSize:12,marginBottom:4}},err):null,
    cands?h('div',{style:{display:'flex',gap:6,flexWrap:'wrap',marginBottom:6}},cands.map(function(c,i){return h('button',{key:i,style:gh,onClick:function(){pick(c);}},c.addr);})):null,
    bld?h('div',{style:{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}},
      h('span',{style:Object.assign({},S.lbl||{},{minWidth:70})},'동 / 호'),
      h('select',{style:Object.assign({},S.sel2||inp,{minWidth:110}),value:needDong?'__none__':dong,disabled:busy,onChange:function(e){if(e.target.value!=='__none__')chooseDong(bld,e.target.value);}},
        (needDong?[h('option',{key:'__none__',value:'__none__'},'동을 고르세요')]:[]).concat(bld.dongs.map(function(d){return h('option',{key:d,value:d},d||'(동 구분 없음)');}))),
      bld.isJiphap?h('select',{style:Object.assign({},S.sel2||inp,{minWidth:130}),value:ho,disabled:busy||!hos.length,onChange:function(e){chooseHo(bld,dong,e.target.value);}},
        [h('option',{key:'',value:''},hos.length?(props.multi?'호를 고르면 표에 추가':'호를 선택하세요'):'호 목록 없음')].concat(hos.map(function(x){return h('option',{key:x.hoNm,value:x.hoNm},x.hoNm+(x.purps?' · '+x.purps:''));}))):null,
      h('span',{style:Object.assign({},hint,/실패|⚠/.test(hoMsg)?{color:'#dc2626',fontWeight:600}:{})},hoMsg),
      h('span',{style:hint},'· 동을 바꾸면 건물 칸(층수·연면적 등)이 그 동 기준으로 다시 채워집니다')):null
  );
}

window.ArapBldrgst={elevBackfill:elevBackfill,buildingNameOnly:buildingNameOnly,search:search,load:load,buildingFields:buildingFields,cleanPurps:cleanPurps,hoList:hoList,unitFields:unitFields,pnuJibun:pnuJibun,firstParcel:firstParcel,autoAddrs:autoAddrs,Panel:Panel,
  _internal:{stripDong:stripDong,stripHo:stripHo,looksRoad:looksRoad,hoKey:hoKey,matchHo:matchHo,numStr:numStr,dot:dot}};
})();
