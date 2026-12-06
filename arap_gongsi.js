/*
 * Ongyeol — 집합건물 앱 공시가격·기준시가 자동 조회 (window.ArapGongsi)
 *
 * 집합건물 앱(s3r86w8a.html) 「1. 접수 · 대상물건」에 지번주소·동·호·기준시점이 채워지면 묻지 않고 바로 조회해 보여 준다.
 *   1) 공동주택가격(아파트·연립·다세대, 국토부 공시) — 그 호의 기준시점 현재 공시 연도 가격 + 연도별 표
 *   2) 그 지번에 공동주택가격이 없으면 개별주택가격(단독·다가구)
 *   3) 둘 다 없으면 국세청 건물 기준시가(arap_gijunsiga.js 엔진, 전유+공용) + 대지권 면적 × 개별공시지가
 * 화면 표시만 한다(평가서·저장 값은 건드리지 않음). 여러 호수는 호마다 공동주택가격을 한 표로.
 * 조회 규칙은 기준시가.html 공동주택가격·개별주택가격과 같다(공시일 통상 4.30 — 기준시점이 그 전이면 직전 연도).
 *
 * 사용: <script src="arap_gijunsiga.js"></script><script src="arap_gongsi.js" defer></script>
 *   <ArapGongsi.Card S={S} C={C} ov={ov}/>            단일 호수
 *   <ArapGongsi.Card S={S} C={C} ov={ov} units={units}/>  여러 호수
 * Copyright (c) 2026 정우진 감정평가사. All Rights Reserved.
 */
(function(root){
'use strict';
var API='https://api.vworld.kr',KEY_STORAGE='exact-vworld-key',DEFAULT_VKEY='8D5CB15B-426D-3015-9680-618B587ACBCB';
var PUB='0430';   // 공동주택가격·개별주택가격 공시일(통상 4월 말)
function getKey(){try{return root.localStorage.getItem(KEY_STORAGE)||DEFAULT_VKEY;}catch(e){return DEFAULT_VKEY;}}
function s(v){return v==null?'':String(v).trim();}
function num(v){var n=Number(String(v==null?'':v).replace(/,/g,''));return isFinite(n)?n:0;}
function won(n){return Math.round(n).toLocaleString('ko-KR');}
function pad(v){return String(v).padStart(2,'0');}

// ── 순수 함수 (tests/jiphap_gongsi.cjs) ──
function normDong(v){return s(v).replace(/\s/g,'').replace(/^제/,'').replace(/동$/,'').replace(/^0+(?=\d)/,'');}
function normHo(v){return s(v).replace(/\s/g,'').replace(/^제/,'').replace(/호$/,'').replace(/^0+(?=\d)/,'');}
function parseDate(v){var m=String(v||'').match(/(\d{4})\D?(\d{1,2})\D?(\d{1,2})/);if(!m)return null;return{y:+m[1],md:pad(m[2])+pad(m[3]),txt:m[1]+'.'+pad(m[2])+'.'+pad(m[3])};}
function applyYear(d){return d?(d.md>=PUB?d.y:d.y-1):0;}
function aptParse(d){
  var r=d&&(d.apartHousingPrices||d.apartHousingPricess);
  if(!r&&d&&typeof d==='object')Object.keys(d).forEach(function(k){if(!r&&d[k]&&typeof d[k]==='object'&&'field' in d[k])r=d[k];});
  var f=r&&r.field;f=f?(Array.isArray(f)?f:[f]):[];
  return{list:f,total:+(r&&r.totalCount)||f.length};
}
function aptPrice(it){if(Number(it.pblntfPc)>0)return Number(it.pblntfPc);
  var k=Object.keys(it).filter(function(k){return /pc$|price|prc/i.test(k)&&Number(it[k])>=1e6;})[0];return k?Number(it[k]):0;}
/** 공시자료 목록에서 본건 호 찾기. 반환 {items, dong(공시자료 표기), note} | {pick:[동 표기…]} | null(못 찾음)
 *  동이 비었거나 표기가 달라도, 그 호수가 한 동에만 있으면 그 동으로 본다. 여러 동에 있으면 고르게 한다. */
function matchUnit(list,dong,ho){
  var nd=normDong(dong),nh=normHo(ho);if(!nh)return null;
  var hm=list.filter(function(it){return normHo(it.hoNm)===nh;});if(!hm.length)return null;
  var dongs=[];hm.forEach(function(it){var d=s(it.dongNm);if(dongs.indexOf(d)<0)dongs.push(d);});
  var hit=dongs.filter(function(d){return normDong(d)===nd;});
  if(nd!==''&&hit.length)return{items:hm.filter(function(it){return normDong(it.dongNm)===nd;}),dong:hit[0],note:''};
  if(dongs.length===1)return{items:hm,dong:dongs[0],note:(nd!==''||dongs[0]!=='')&&normDong(dongs[0])!==nd?'공시자료의 동 표기는 「'+(dongs[0]||'없음')+'」입니다':''};
  return{pick:dongs};
}
/** 한 호의 연도별 목록(연·월마다 가장 늦게 고친 1건, 최신 먼저)과 적용 연도 가격 */
function unitYears(items,ay){
  var m={};items.forEach(function(it){var k=s(it.stdrYear)+'-'+s(it.stdrMt),o=m[k];if(!o||s(it.lastUpdtDt)>s(o.lastUpdtDt))m[k]=it;});
  var rows=Object.keys(m).map(function(k){return m[k];}).sort(function(a,b){return (s(b.stdrYear)+pad(s(b.stdrMt))).localeCompare(s(a.stdrYear)+pad(s(a.stdrMt)));});
  var cur=null;rows.forEach(function(it){if(!cur&&+it.stdrYear===ay&&aptPrice(it)>0)cur=it;});
  return{rows:rows,cur:cur};
}
function houseYears(fields){var m={};
  (fields||[]).forEach(function(f){var y=s(f.stdrYear),k=Number(f.housePc)>=1e6?'housePc':Object.keys(f).filter(function(k){return /pc$|price|prc|amount/i.test(k)&&Number(f[k])>=1e6;})[0];if(!y||!k)return;
    if(!m[y]||s(f.lastUpdtDt)>=m[y].upd)m[y]={year:+y,price:+f[k],plot:+f.calcPlotAr||0,bldCalc:+f.buldCalcTotAr||0,upd:s(f.lastUpdtDt)};});
  return Object.keys(m).map(function(k){return m[k];}).sort(function(a,b){return b.year-a.year;});}
function housePick(years,ay){if(!years.length)return null;var h=null;years.forEach(function(x){if(!h&&x.year<=ay)h=x;});h=h||years[years.length-1];return{h:h,exact:h.year===ay};}
function landPick(fields,year){if(!fields.length)return null;
  var pool=fields.filter(function(f){return s(f.stdrYear)===String(year);});if(!pool.length)pool=fields;
  var b=null;pool.forEach(function(f){if(!b||s(f.stdrYear)>s(b.stdrYear)||(s(f.stdrYear)===s(b.stdrYear)&&s(f.lastUpdtDt)>s(b.lastUpdtDt)))b=f;});
  return b&&Number(b.pblntfPclnd)>0?{year:+b.stdrYear,price:Number(b.pblntfPclnd),exact:s(b.stdrYear)===String(year)}:null;}
/** 공동주택가격·개별주택가격이 없을 때: 건물 기준시가(전유+공용) + 대지권 × 개별공시지가. land={year,price} */
function calcGijun(ov,land,d,G,P){
  ov=ov||{};
  if(!G)return{err:'arap_gijunsiga.js 로드 실패'};
  var expos=num(ov.area),pub=num(ov.commonArea),area=expos+pub,miss=[];
  var built=+((s(ov.approvalDate).match(/\d{4}/)||[])[0]||0);
  var top=parseInt(s(ov.floors).split('/')[0].replace(/\D/g,''),10)||0;
  var fl=s(ov.floor),ug=/^(지|B|b|-)/.test(fl),n=parseInt((fl.match(/\d+/)||['0'])[0],10)||0;
  var purps=s(ov.mainUseJeonyu)||s(ov.mainUse);
  if(!(area>0))miss.push('전유면적');if(!built)miss.push('사용승인일');if(!purps)miss.push('주용도');if(!s(ov.structure))miss.push('주구조');if(!(land&&land.price>0))miss.push('개별공시지가');
  if(miss.length)return{miss:miss};
  var year=G.noticeYear(d?d.y:new Date().getFullYear());
  var row=G.rowFromRegister({gb:ug?'지하':'지상',name:(ug?'지':'')+(n||1)+'층',purps:purps,area:area,attach:'주건축물'},s(ov.mainUse),top,num(ov.totalFloorArea));
  // 호 면적이 작다고 등록된 업무시설이 근생이 되지는 않는다(집합건물_기준시가 계산기와 같은 규칙)
  if(!/근린생활/.test(purps)&&/업무시설|사무소/.test(purps)&&!/오피스텔/.test(purps)){row.use=29;row.why='업무시설(사무소) 29번';row.note='';}
  row.area=area;
  var res=G.compute({year:year,structNo:G.mapStructure(s(ov.structure))[0],structText:s(ov.structure),built:built,top:top,landPrice:land.price,roof:G.mapRoof(s(ov.structure)),intel:0,
    scaleArea:num(ov.totalFloorArea),rows:[row]});
  if(!res.ready)return{miss:res.missing};
  var l=res.lines[0],lr=P&&P.landRightArea?P.landRightArea(ov,ov.landArea):(num(ov.landArea)||null);
  var landVal=lr>0?Math.round(lr*land.price):null;
  return{year:year,base:res.base,loc:res.loc,line:l,row:row,area:area,expos:expos,pub:pub,built:built,top:top,bldYD:res.totYD,bldSJ:res.totSJ,
    landRight:lr>0?lr:null,landVal:landVal,totYD:landVal==null?null:res.totYD+landVal,totSJ:landVal==null?null:res.totSJ+landVal,flag:row.note||''};
}

// ── 호출 (V-World: fetch → JSONP 보조, 같은 주소는 한 번만) ──
var CACHE={};
function tryFetch(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();});}
function tryJsonp(u){return new Promise(function(res,rej){
  var cb='__arapgs'+Math.floor(Math.random()*1e9),sc=document.createElement('script'),done=false;
  root[cb]=function(d){done=true;cl();res(d);};
  function cl(){delete root[cb];if(sc.parentNode)sc.parentNode.removeChild(sc);}
  sc.onerror=function(){if(!done){cl();rej(new Error('JSONP 실패'));}};
  setTimeout(function(){if(!done){cl();rej(new Error('시간초과'));}},10000);
  sc.src=u+(u.indexOf('?')>=0?'&':'?')+'callback='+cb;document.head.appendChild(sc);});}
function callApi(u){
  if(CACHE[u])return CACHE[u];
  var p=tryFetch(u).catch(function(){return tryJsonp(u);}).catch(function(){return tryJsonp(u);});
  CACHE[u]=p;p.catch(function(){delete CACHE[u];});
  return p;
}
function nedUrl(op,pnu,extra){return API+'/ned/data/'+op+'?key='+getKey()+'&pnu='+pnu+'&format=json'+(extra||'');}
function aptUrl(pnu,o){return nedUrl('getApartHousingPriceAttr',pnu,'&numOfRows=1000&pageNo='+(o.page||1)+(o.year?'&stdrYear='+o.year:'')
  +(o.dong!=null&&o.dong!==''?'&dongNm='+encodeURIComponent(o.dong):'')+(o.ho!=null&&o.ho!==''?'&hoNm='+encodeURIComponent(o.ho):''));}
async function aptAll(pnu,o,onProg){
  var p=aptParse(await callApi(aptUrl(pnu,Object.assign({},o,{page:1})))),all=p.list.slice();
  var size=Math.max(1,p.list.length),pages=Math.min(100,Math.ceil(p.total/size));
  for(var pg=2;pg<=pages;pg+=4){
    if(onProg)onProg(all.length,p.total);
    var batch=[];for(var k=pg;k<pg+4&&k<=pages;k++)batch.push(callApi(aptUrl(pnu,Object.assign({},o,{page:k}))).then(function(d){return aptParse(d).list;}).catch(function(){return [];}));
    (await Promise.all(batch)).forEach(function(l){all=all.concat(l);});
  }
  return all;
}
async function resolvePnu(jibun){
  var B=root.ArapBldrgst;if(!B)throw new Error('arap_bldrgst.js 로드 실패');
  var q=B.firstParcel(jibun),c=await B.search(q),nz=function(v){return s(v).replace(/\s/g,'');};
  // 후보가 여럿이어도 넣은 주소와 글자가 같은 곳이 있으면 그곳(시·구·동까지 쓴 경우) — 없을 때만 첫 번째로 조회하고 알린다
  var ex=c.filter(function(x){return nz(x.addr)===nz(q);})[0];
  return ex?{pnu:ex.id,addr:ex.addr,many:1}:{pnu:c[0].id,addr:c[0].addr,many:c.length};
}
/** 그 지번의 공동주택가격 한 해 목록(적용 연도 → 직전 연도 → 전체) */
async function aptYearList(pnu,ay,onProg){
  var list=await aptAll(pnu,{year:ay},onProg),used=ay;
  if(!list.length){list=await aptAll(pnu,{year:ay-1},onProg);used=ay-1;}
  if(!list.length){list=await aptAll(pnu,{},onProg);used=0;}
  return{list:list,year:used};
}
/** 단일 호수 조회. 반환 {kind:'apt'|'aptPick'|'house'|'gijun', …} */
async function lookup(ov,forced,onProg){
  var d=parseDate(ov.baseDate),dd=d||parseDate(new Date().toISOString()),ay=applyYear(dd);
  var loc=await resolvePnu(ov.jibun),out={pnu:loc.pnu,addr:loc.addr,many:loc.many,date:d,ay:ay};
  var dong=forced?forced.dong:ov.dong,ho=forced?forced.ho:ov.ho;
  // 1) 그 호만 걸러 받기(전체 연도, 한 쪽) — 대단지를 통째로 받지 않게
  var m=null,hist=[];
  if(normHo(ho)){
    try{hist=aptParse(await callApi(aptUrl(loc.pnu,{ho:normHo(ho)}))).list;m=matchUnit(hist,dong,ho);}catch(e){console.error('공동주택가격(호)',e);}
  }
  // 2) 못 찾았으면 그 지번 한 해 목록으로 다시 찾고, 그래도 없으면 고르게 한다
  var yl=null;
  if(!m||m.pick){
    yl=await aptYearList(loc.pnu,ay,onProg);
    if(yl.list.length){
      var m2=matchUnit(yl.list,dong,ho);
      if(m2&&m2.items){
        var one=m2.items[0];m=m2;
        try{var h2=aptParse(await callApi(aptUrl(loc.pnu,{dong:s(one.dongNm),ho:s(one.hoNm)}))).list.filter(function(it){return s(it.dongNm)===s(one.dongNm)&&s(it.hoNm)===s(one.hoNm);});
          if(h2.length)m={items:m2.items.concat(h2),dong:m2.dong,note:m2.note};}catch(e){console.error(e);}
      }else{
        var amb=!!(m2&&m2.pick),nh=normHo(ho),seen={},units=[];   // amb: 그 호수가 여러 동에 있음 → 그 호만 추려 동을 고르게
        yl.list.forEach(function(it){if(amb&&normHo(it.hoNm)!==nh)return;var k=s(it.dongNm)+'|'+s(it.hoNm);if(seen[k])return;seen[k]=1;units.push({dong:s(it.dongNm),ho:s(it.hoNm),floor:s(it.floorNm),ar:s(it.prvuseAr)});});
        units.sort(function(a,b){return a.dong.localeCompare(b.dong,'ko',{numeric:true})||a.ho.localeCompare(b.ho,'ko',{numeric:true});});
        return Object.assign(out,{kind:'aptPick',amb:amb,units:units,name:s(yl.list[0].aphusNm),year:yl.year,want:[s(dong),s(ho)].filter(Boolean).join(' ')});
      }
    }
  }
  if(m&&m.items){
    var uy=unitYears(m.items,ay),top=uy.rows[0]||{};
    return Object.assign(out,{kind:'apt',rows:uy.rows,cur:uy.cur,dong:s(top.dongNm),ho:s(top.hoNm),name:s(top.aphusNm),se:s(top.aphusSeCodeNm),ar:s(top.prvuseAr),note:m.note});
  }
  // 3) 공동주택가격 없는 지번 — 개별주택가격, 그것도 없으면 기준시가 계산용 공시지가
  var res=await Promise.all([
    callApi(nedUrl('getIndvdHousingPriceAttr',loc.pnu,'&numOfRows=100&pageNo=1')).catch(function(e){return{err:String(e&&e.message||e)};}),
    callApi(nedUrl('getLandCharacteristics',loc.pnu,'&numOfRows=100&pageNo=1')).catch(function(e){return{err:String(e&&e.message||e)};})
  ]);
  var hr=res[0]&&(res[0].indvdHousingPrices||res[0].indvdHousingPricess),hf=(hr&&hr.field)||[];hf=Array.isArray(hf)?hf:[hf];
  var years=houseYears(hf);
  if(years.length){var hp=housePick(years,ay);return Object.assign(out,{kind:'house',years:years,h:hp.h,exact:hp.exact});}
  var lr=res[1]&&res[1].landCharacteristicss,lf=(lr&&lr.field)||[];lf=Array.isArray(lf)?lf:[lf];
  return Object.assign(out,{kind:'gijun',land:landPick(lf,dd.y),landErr:(res[1]&&res[1].err)||''});
}
/** 여러 호수 조회. 반환 {kind:'aptMulti', rows:[{u, it|null}]} | {kind:'house'|'none'} */
async function lookupMulti(ov,units,onProg){
  var d=parseDate(ov.baseDate),dd=d||parseDate(new Date().toISOString()),ay=applyYear(dd);
  var loc=await resolvePnu(ov.jibun),out={pnu:loc.pnu,addr:loc.addr,many:loc.many,date:d,ay:ay};
  var yl=await aptYearList(loc.pnu,ay,onProg);
  if(yl.list.length){
    var rows=units.map(function(u){var m=matchUnit(yl.list,s(u.dong)||s(ov.dong),u.ho),it=null;
      if(m&&m.items){var uy=unitYears(m.items,yl.year||ay);it=uy.cur||uy.rows[0]||null;}
      return{u:u,it:it,pick:!!(m&&m.pick)};});
    return Object.assign(out,{kind:'aptMulti',rows:rows,year:yl.year,name:s(yl.list[0].aphusNm)});
  }
  var hd=await callApi(nedUrl('getIndvdHousingPriceAttr',loc.pnu,'&numOfRows=100&pageNo=1')).catch(function(){return null;});
  var hr=hd&&(hd.indvdHousingPrices||hd.indvdHousingPricess),hf=(hr&&hr.field)||[];hf=Array.isArray(hf)?hf:[hf];
  var years=houseYears(hf);
  if(years.length){var hp=housePick(years,ay);return Object.assign(out,{kind:'house',years:years,h:hp.h,exact:hp.exact});}
  return Object.assign(out,{kind:'none'});
}

// ── React 카드 ──
function Card(props){
  var R=root.React,h=R.createElement,useState=R.useState,useEffect=R.useEffect,useRef=R.useRef;
  var S=props.S||{},C=props.C||{},ov=props.ov||{},units=props.units||null;
  var a=useState(null),res=a[0],setRes=a[1];
  var b=useState(''),msg=b[0],setMsg=b[1];
  var c=useState(''),err=c[0],setErr=c[1];
  var e2=useState(null),forced=e2[0],setForced=e2[1];
  var f2=useState(0),tick=f2[0],setTick=f2[1];
  var g2=useState(''),copied=g2[0],setCopied=g2[1];
  var seq=useRef(0);
  var uKey=units?units.map(function(u){return s(u.dong)+'|'+s(u.ho);}).join(','):s(ov.dong)+'|'+s(ov.ho);
  var key=[s(ov.jibun),uKey,s(ov.baseDate)].join('#');
  var ready=!!s(ov.jibun)&&(units?units.some(function(u){return s(u.ho);}):true);
  useEffect(function(){setForced(null);},[s(ov.jibun),uKey]);
  useEffect(function(){
    if(!ready){setRes(null);setMsg('');setErr('');return;}
    var my=++seq.current;
    var t=setTimeout(async function(){
      setErr('');setMsg('공시가격 조회 중…');
      try{
        var prog=function(n,tot){if(my===seq.current)setMsg('공동주택가격 받는 중… '+n.toLocaleString()+' / '+tot.toLocaleString()+'건');};
        var r=units?await lookupMulti(ov,units.filter(function(u){return s(u.ho);}),prog):await lookup(ov,forced,prog);
        if(my!==seq.current)return;
        setRes(r);setMsg('');
        if(root.arapVisitLog)root.arapVisitLog('공시가격',r.kind+' '+r.addr);
      }catch(e){if(my!==seq.current)return;console.error('공시가격',e);setRes(null);setMsg('');setErr('조회 실패: '+(e&&e.message||e));}
    },900);
    return function(){clearTimeout(t);};
  },[key,forced&&forced.dong+'|'+forced.ho,tick]);

  var hint={fontSize:11,color:'#64748b'},big={fontSize:22,fontWeight:800,color:C.pri||'#1a2744',margin:'4px 0'};
  var th={padding:'4px 8px',background:C.hdr||'#f0f2f5',border:'1px solid '+(C.bdr||'#e2e5ea'),fontSize:11,fontWeight:700,textAlign:'center'};
  var td={padding:'4px 8px',border:'1px solid '+(C.bdr||'#e2e5ea'),fontSize:12,textAlign:'right'};
  var tdc=Object.assign({},td,{textAlign:'center'});
  var gh=Object.assign({},S.btn||{},{background:'#fff',color:C.acc||'#2563eb',border:'1px solid '+(C.acc||'#2563eb'),padding:'3px 10px',fontSize:11});
  function copy(text){var ok=function(){setCopied('복사됨');setTimeout(function(){setCopied('');},1500);};
    try{navigator.clipboard.writeText(text).then(ok,function(){root.prompt('복사하세요',text);});}catch(e){root.prompt('복사하세요',text);}}
  var d=res&&res.date,whyYear=res?(d?'기준시점 '+d.txt+' · 그해 공시일(통상 4.30) '+(d.y===res.ay?'이후 → 당해':'전 → 직전 연도')+' '+res.ay+'년 가격':'기준시점이 비어 있어 오늘 기준 '+res.ay+'년 가격'):'';
  var body=null;

  if(!ready)body=h('div',{style:hint},'지번주소'+(units?'와 호':'')+'가 채워지면 공동주택가격·개별주택가격·기준시가를 자동으로 조회합니다.');
  else if(res&&res.kind==='apt'){
    var cur=res.cur,label=[res.name,res.dong?(/^\d+$/.test(res.dong)?res.dong+'동':res.dong):'',/^\d+$/.test(res.ho)?res.ho+'호':res.ho].filter(Boolean).join(' ');
    var text='[공동주택가격] '+res.addr+' '+label+(res.ar?' (전용 '+res.ar+'㎡)':'')+'\n'+(cur?res.ay+'년 공동주택가격 '+won(aptPrice(cur))+'원':res.ay+'년 가격 없음')+'\n'+whyYear;
    body=h('div',null,
      h('div',{style:{fontSize:12,fontWeight:700}},'🏠 공동주택가격 ',h('span',{style:hint},label+(res.ar?' · 전용 '+res.ar+'㎡':'')+(res.se?' · '+res.se:''))),
      h('div',{style:big},cur?won(aptPrice(cur))+'원':'—'),
      h('div',{style:Object.assign({},hint,cur?{}:{color:'#b45309',fontWeight:600})},cur?whyYear+' 적용':res.ay+'년 공동주택가격이 조회되지 않습니다(아직 미공시이거나 그해 공시 대상 아님) — 아래 연도별 표와 부동산공시가격 알리미에서 확인하세요'),
      res.note?h('div',{style:Object.assign({},hint,{color:'#b45309'})},'※ '+res.note):null,
      h('div',{style:hint},'토지+건물 일괄 가격이며 그대로 세법상 기준시가입니다(상증세법 §61①4호, 소득세법 §99①1호 라목).'),
      h('details',{style:{marginTop:6}},h('summary',{style:{cursor:'pointer',fontSize:12}},'연도별 공동주택가격 ('+res.rows.length+'개 연도)'),
        h('table',{style:{borderCollapse:'collapse',marginTop:6}},h('tbody',null,
          h('tr',null,['공시연도','기준월','공동주택가격(원)','전용면적(㎡)','전용 ㎡당(원)',''].map(function(x,i){return h('th',{key:i,style:th},x);})),
          res.rows.map(function(it,i){var p=aptPrice(it),ar=Number(it.prvuseAr)||0,on=it===cur;
            return h('tr',{key:i,style:on?{background:C.sel||'#eff6ff',fontWeight:700}:null},h('td',{style:tdc},s(it.stdrYear)),h('td',{style:tdc},s(it.stdrMt)),h('td',{style:td},p?won(p):'—'),h('td',{style:td},ar||''),h('td',{style:td},p&&ar?won(p/ar):''),h('td',{style:tdc},on?'적용':''));})))),
      h('div',{style:{marginTop:6}},h('button',{style:gh,onClick:function(){copy(text);}},copied||'📋 금액·내역 복사')));
  }
  else if(res&&res.kind==='aptPick'){
    body=h('div',null,
      h('div',{style:{fontSize:12,fontWeight:700,color:'#b45309'}},'🏠 공동주택가격 — '+(res.amb?'「'+res.want+'」 호가 이 지번('+(res.name||res.addr)+') 여러 동에 있습니다. 동을 넣거나 아래에서 고르세요.'
        :'이 지번('+(res.name||res.addr)+')에 공시가격은 있으나 '+(res.want?'「'+res.want+'」 호를 ':'호를 ')+'찾지 못했습니다. 공시자료에서 고르세요.')),
      h('select',{style:Object.assign({},S.sel2||S.inp||{},{minWidth:220,marginTop:6}),value:'',onChange:function(e){var v=e.target.value;if(!v)return;var u=res.units[+v];setForced({dong:u.dong,ho:u.ho});}},
        [h('option',{key:'',value:''},'동·호 고르기 ('+res.units.length+'개)')].concat(res.units.map(function(u,i){return h('option',{key:i,value:i},[u.dong,u.ho,u.ar?'전용 '+u.ar+'㎡':''].filter(Boolean).join(' · '));}))));
  }
  else if(res&&res.kind==='aptMulti'){
    var tot=0,arTot=0,miss=0;res.rows.forEach(function(r){if(r.it){tot+=aptPrice(r.it);arTot+=Number(r.it.prvuseAr)||0;}else miss++;});
    var lines=res.rows.map(function(r){return [s(r.u.dong)||s(ov.dong),s(r.u.ho),r.it?s(r.it.prvuseAr):'',r.it?aptPrice(r.it):'',r.it?s(r.it.stdrYear):''].join('\t');});
    body=h('div',null,
      h('div',{style:{fontSize:12,fontWeight:700}},'🏠 공동주택가격 ',h('span',{style:hint},(res.name||'')+' · '+res.rows.length+'개 호 · '+whyYear)),
      h('div',{style:big},won(tot)+'원',h('span',{style:Object.assign({},hint,{marginLeft:8,fontWeight:400})},'합계'+(miss?' (못 찾은 호 '+miss+'개 제외)':''))),
      h('table',{style:{borderCollapse:'collapse',marginTop:4}},h('tbody',null,
        h('tr',null,['동','호','전용면적(㎡)','공동주택가격(원)','공시연도'].map(function(x,i){return h('th',{key:i,style:th},x);})),
        res.rows.map(function(r,i){return h('tr',{key:i},h('td',{style:tdc},s(r.u.dong)||s(ov.dong)),h('td',{style:tdc},s(r.u.ho)),h('td',{style:td},r.it?s(r.it.prvuseAr):''),
          h('td',{style:Object.assign({},td,r.it?{}:{color:'#b45309'})},r.it?won(aptPrice(r.it)):(r.pick?'동을 넣어 주세요':'공시자료에 없음')),h('td',{style:tdc},r.it?s(r.it.stdrYear)+(+r.it.stdrYear!==res.ay?' ⚠':''):''));}),
        h('tr',{style:{fontWeight:700,background:C.hdr||'#f0f2f5'}},h('td',{style:tdc,colSpan:2},'합계'),h('td',{style:td},arTot?Number(arTot.toFixed(4)):''),h('td',{style:td},won(tot)),h('td',{style:tdc},'')))),
      h('div',{style:hint},'호별 토지+건물 일괄 가격이며 그대로 세법상 기준시가입니다. ⚠ 표시는 적용 연도('+res.ay+'년) 가격이 없어 다른 연도 값을 보여 준 호입니다.'),
      h('div',{style:{marginTop:6}},h('button',{style:gh,onClick:function(){copy(['동\t호\t전용면적\t공동주택가격\t공시연도'].concat(lines).join('\n'));}},copied||'📋 표 복사')));
  }
  else if(res&&res.kind==='house'){
    var hh=res.h;
    body=h('div',null,
      h('div',{style:{fontSize:12,fontWeight:700}},'🏠 개별주택가격 '+hh.year+'년 ',h('span',{style:hint},'이 지번은 공동주택가격이 없고 개별주택가격이 공시되어 있습니다(단독·다가구)')),
      h('div',{style:big},won(hh.price)+'원'),
      h('div',{style:Object.assign({},hint,res.exact?{}:{color:'#b45309',fontWeight:600})},res.exact?whyYear+' 적용':res.ay+'년 개별주택가격이 조회되지 않아 '+hh.year+'년 가격을 보여 줍니다 — 부동산공시가격 알리미에서 확인하세요'),
      h('div',{style:hint},'주택+부속토지 전체(한 필지) 가격입니다. 호 하나의 가격이 아니므로 구분소유 호에는 그대로 쓰지 않습니다.'+(hh.plot?' 산정 대지면적 '+hh.plot+'㎡':'')+(hh.bldCalc?' · 산정 건물면적 '+hh.bldCalc+'㎡':'')),
      h('details',{style:{marginTop:6}},h('summary',{style:{cursor:'pointer',fontSize:12}},'연도별 개별주택가격 ('+res.years.length+'개 연도)'),
        h('table',{style:{borderCollapse:'collapse',marginTop:6}},h('tbody',null,
          h('tr',null,['공시연도','개별주택가격(원)',''].map(function(x,i){return h('th',{key:i,style:th},x);})),
          res.years.map(function(x,i){return h('tr',{key:i,style:x===hh?{background:C.sel||'#eff6ff',fontWeight:700}:null},h('td',{style:tdc},x.year),h('td',{style:td},won(x.price)),h('td',{style:tdc},x===hh?'적용':''));})))));
  }
  else if(res&&res.kind==='gijun'){
    var g=calcGijun(ov,res.land,res.date,root.ArapGijunsiga,root.ArapJiphapParcels);
    var head=h('div',{style:{fontSize:12,fontWeight:700}},'🏢 기준시가 (토지 + 건물) ',h('span',{style:hint},'이 지번은 공동주택가격·개별주택가격이 없어 국세청 건물 기준시가와 개별공시지가로 계산합니다'));
    var nts=h('div',{style:Object.assign({},hint,{color:'#b45309'})},'※ 오피스텔·상업용 건물로 국세청이 호별로 일괄 고시한 곳이면 그 고시가격이 우선입니다(홈택스 → 기준시가 조회). 아래는 일괄 고시가 없을 때의 계산값입니다.');
    if(g.err||g.miss)body=h('div',null,head,h('div',{style:Object.assign({},hint,{marginTop:4,color:'#b45309',fontWeight:600})},g.err||(g.miss.join('·')+'이(가) 있어야 계산됩니다'+(res.landErr?' (공시지가 조회 실패: '+res.landErr+')':''))),nts);
    else{
      var l=g.line,rrT=String(l.rrYD).replace(/0+$/,'').replace(/\.$/,'');
      var gt='[기준시가] '+res.addr+' '+[s(ov.dong),s(ov.ho)].filter(Boolean).join(' ')+'\n건물 '+won(g.bldYD)+'원(양도용) / '+won(g.bldSJ)+'원(상속·증여용) · '+g.area+'㎡'
        +(g.landVal!=null?'\n토지 '+won(g.landVal)+'원 (대지권 '+Number(g.landRight.toFixed(4))+'㎡ × '+won(res.land.price)+'원/㎡)\n합계 '+won(g.totYD)+'원(양도용) / '+won(g.totSJ)+'원(상속·증여용)':'');
      body=h('div',null,head,
        h('div',{style:big},g.totSJ!=null?won(g.totSJ)+'원':'건물 '+won(g.bldSJ)+'원',h('span',{style:Object.assign({},hint,{marginLeft:8,fontWeight:400})},'상속·증여용'+(g.totYD!=null?' · 양도용(조정률 없음) '+won(g.totYD)+'원':' · 양도용 '+won(g.bldYD)+'원'))),
        h('table',{style:{borderCollapse:'collapse',marginTop:4}},h('tbody',null,
          h('tr',null,['구분','산식','㎡당(원)','면적(㎡)','금액(원)'].map(function(x,i){return h('th',{key:i,style:th},x);})),
          h('tr',null,h('td',{style:tdc},'건물(양도용)'),h('td',{style:Object.assign({},td,{textAlign:'left'})},won(g.base)+' × 구조 '+l.sIdx+' × 용도 '+l.u+' × 위치 '+g.loc.idx+' × 잔가율 '+rrT),h('td',{style:td},won(l.unitYD)),h('td',{style:td},g.area),h('td',{style:td},won(g.bldYD))),
          h('tr',null,h('td',{style:tdc},'건물(상속·증여용)'),h('td',{style:Object.assign({},td,{textAlign:'left'})},'위 산식 × 조정률 '+Number(l.adj.toFixed(4))),h('td',{style:td},won(l.unitSJ)),h('td',{style:td},g.area),h('td',{style:td},won(g.bldSJ))),
          h('tr',null,h('td',{style:tdc},'토지'),h('td',{style:Object.assign({},td,{textAlign:'left'})},g.landVal!=null?'대지권 면적 × '+res.land.year+'년 개별공시지가':'대지권비율 분자(분모)를 넣으면 계산됩니다'),h('td',{style:td},won(res.land.price)),h('td',{style:td},g.landRight!=null?Number(g.landRight.toFixed(4)):''),h('td',{style:td},g.landVal!=null?won(g.landVal):'—')))),
        h('div',{style:hint},g.year+'년 고시 · '+g.built+'년 신축 · 최고층수 '+g.top+'층 · 면적은 전유 '+g.expos+' + 공용 '+g.pub+'㎡ · 용도: '+(g.row.why||('지수 '+l.u))+(res.land.exact?'':' · ⚠ '+(d?d.y:'')+'년 공시지가가 없어 '+res.land.year+'년 값 사용')+(/외\s*\d+\s*필지/.test(s(ov.jibun))?' · ⚠ 여러 필지 — 공시지가는 대표 지번 것만 씀':'')),
        g.flag?h('div',{style:Object.assign({},hint,{color:'#b45309'})},'※ 용도 확인: '+g.flag):null,
        nts,
        h('div',{style:{marginTop:6}},h('button',{style:gh,onClick:function(){copy(gt);}},copied||'📋 금액·내역 복사')));
    }
  }
  else if(res&&res.kind==='none')body=h('div',{style:hint},'이 지번은 공동주택가격·개별주택가격이 없습니다. 비주거 호는 기준시가 계산기 「집합건물」 탭에서 호별로 계산하세요.');

  return h('div',{style:Object.assign({},S.card||{},{background:'#fffbeb',border:'1px solid #fde68a'})},
    h('div',{style:Object.assign({},S.h2||{},{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'})},'🏷 공시가격 · 기준시가 ',
      h('span',{style:{fontSize:11,fontWeight:400,color:'#64748b'}},'(지번·동·호·기준시점으로 자동 조회 — 화면 표시만, 평가서에는 들어가지 않습니다)'),
      ready?h('button',{style:gh,onClick:function(){CACHE={};setTick(tick+1);}},'↻ 다시 조회'):null),
    msg?h('div',{style:{fontSize:12,color:'#92400e',fontWeight:600}},msg):null,
    err?h('div',{style:{padding:'6px 10px',background:'#fef2f2',border:'1px solid #fecaca',borderRadius:4,color:'#dc2626',fontSize:12}},err):null,
    res&&res.many>1?h('div',{style:hint},'같은 지번이 '+res.many+'곳에 있어 첫 번째('+res.addr+')로 조회했습니다 — 지번주소에 시·구·동을 넣어 주세요.'):null,
    msg?null:body);
}

root.ArapGongsi={Card:Card,lookup:lookup,lookupMulti:lookupMulti,
  _internal:{normDong:normDong,normHo:normHo,parseDate:parseDate,applyYear:applyYear,aptParse:aptParse,aptPrice:aptPrice,matchUnit:matchUnit,unitYears:unitYears,houseYears:houseYears,housePick:housePick,landPick:landPick,calcGijun:calcGijun}};
})(typeof window!=='undefined'?window:globalThis);
