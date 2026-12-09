/* arap_toji_xlsx.js — 토지건물 앱 → 엑셀(.xlsx) 내려받기 (2026-12-08)
 * 시트 5개: 1.개요·토지평가(개요·본건 토지·공시지가기준법·거래사례비교법) / 2.건물평가 / 3.시산가액(토지·건물·파트너 비교·기준시가 참고)
 *          4.청구서 / 5.위치도(지금 찍어 둔 캡처, 없으면 그 자리에서 「이 탭」 캡처)
 * 값은 앱이 계산한 결과(GONGSI_RESULT·GEORAE_RESULT·BLD_RESULT …)에서 가져오되, 칸마다 같은 계산을 엑셀 수식으로 다시 건다
 * (수식 결과 = 앱 값, 캐시값도 같이 넣음). 평가사가 직접 고친 값(결정단가·보정치 등)은 수식 대신 그 값 + 메모.
 * 시점수정치는 월별 지가변동률을 곱하는 수식 자체가 산출내역(=ROUND((1+0.123/100)*(1+0.2/100*15/30),5)), 옆 칸에 글로도.
 * 모양: 맑은 고딕 10, 눈금선 끔, 테두리 연회색. 색은 구역 표시로만 — 본건 검정 · 표준지 파랑 · 평가사례 초록 · 거래사례 주황.
 * 앱 전역(LANDS·STDS·TRADES·APPRS·calc 결과·cgVal 등)을 그대로 읽는다 — 토지건물.html 맨 끝에서 불러올 것.
 */
(function(g){
'use strict';
var FONT='맑은 고딕';
var LINE='FFD9D9D9',SUB='FF7F7F7F';
var TH={
  subj:{t:'FF000000',bg:'FFF2F2F2'},
  std:{t:'FF1F4E9F',bg:'FFEAF0FA'},
  appr:{t:'FF2E7D32',bg:'FFEAF4EA'},
  trade:{t:'FFC0560F',bg:'FFFCEFE6'},
  gray:{t:'FF404040',bg:'FFF2F2F2'}
};
var NF={won:'#,##0',area:'#,##0.00',f3:'0.000',f5:'0.00000',f2:'0.00',pct:'0.00%',int:'0',date:'yyyy.mm.dd'};
var SH={s1:'1.개요·토지평가',s2:'2.건물평가',s3:'3.시산가액',s4:'4.청구서',s5:'5.위치도'};

// ── 작은 도구 ──
function N(v){return typeof num==='function'?num(v):(parseFloat(String(v==null?'':v).replace(/[^\d.\-]/g,''))||0);}
function S(v){return String(v==null?'':v).trim();}
function has(v){return S(v)!=='';}
function colL(c){var s='';while(c>0){var m=(c-1)%26;s=String.fromCharCode(65+m)+s;c=Math.floor((c-1)/26);}return s;}
function A(r,c,abs){return abs?('$'+colL(c)+'$'+r):(colL(c)+r);}
function X(sheet,r,c){return "'"+sheet+"'!"+A(r,c);}   // 다른 시트 칸
function dt(s){var p=typeof parseYmd==='function'?parseYmd(S(s).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3')):null;return p?new Date(Date.UTC(p.y,p.mo-1,p.d)):null;}
function ymTxt(ym){return Math.floor(ym/100)+'.'+String(ym%100).padStart(2,'0');}
function f5(v){return (Math.round(v*1e5)/1e5).toFixed(5);}
function same(a,b,eps){return Math.abs((+a||0)-(+b||0))<=(eps||0.5);}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function loadScript(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=function(){rej(new Error('엑셀 엔진(ExcelJS)을 못 불러왔습니다 — 인터넷 연결을 확인해 주세요.'));};document.head.appendChild(s);});}

// ── 칸 쓰기 ──
// v: 값 | {f:'수식', v:결과} | Date. o: {fmt, b(굵게), c(글자색), bg, al('l'|'c'|'r'), wrap, note, i(기울임), sz}
function put(ws,r,c,v,o){
  o=o||{};var cell=ws.getCell(r,c);
  if(v&&typeof v==='object'&&!(v instanceof Date)&&v.f!=null){cell.value={formula:String(v.f).replace(/^=/,''),result:(v.v==null||(typeof v.v==='number'&&!isFinite(v.v)))?undefined:v.v};}
  else cell.value=(v===undefined?null:v);
  var isNum=(typeof v==='number')||(v&&v.f!=null&&typeof v.v==='number');
  cell.font={name:FONT,size:o.sz||10,bold:!!o.b,italic:!!o.i,color:{argb:o.c||'FF000000'}};
  if(o.fmt)cell.numFmt=o.fmt;
  var h=o.al==='l'?'left':o.al==='c'?'center':o.al==='r'?'right':(isNum||v instanceof Date?'right':'center');
  // 넘치지 않게: 줄바꿈 칸이 아닌 글자 칸은 칸 너비에 맞춰 줄여 보인다(옆 칸으로 안 번짐)
  cell.alignment={horizontal:h,vertical:'middle',wrapText:!!o.wrap,shrinkToFit:(!o.wrap&&typeof v==='string'),indent:(h==='left'?1:0)};
  if(o.bg)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:o.bg}};
  if(o.border!==false)cell.border=bd();
  if(o.note)cell.note=o.note;
  return cell;
}
function bd(){var l={style:'thin',color:{argb:LINE}};return {top:l,left:l,bottom:l,right:l};}
function title(ws,r,text,th,sub){
  var c=ws.getCell(r,2);c.value=text;c.font={name:FONT,size:11,bold:true,color:{argb:(th||TH.subj).t}};c.alignment={vertical:'middle'};
  if(sub){var d=ws.getCell(r,2);d.value={richText:[{text:text,font:{name:FONT,size:11,bold:true,color:{argb:(th||TH.subj).t}}},{text:'   '+sub,font:{name:FONT,size:9,color:{argb:SUB}}}]};}
  ws.getRow(r).height=22;return r+1;
}
function bigTitle(ws,r,text,sub){
  var c=ws.getCell(r,2);c.value={richText:[{text:text,font:{name:FONT,size:14,bold:true,color:{argb:'FF000000'}}}].concat(sub?[{text:'   '+sub,font:{name:FONT,size:9,color:{argb:SUB}}}]:[])};
  c.alignment={vertical:'middle'};ws.getRow(r).height=26;return r+2;
}
function head(ws,r,c0,heads,th){th=th||TH.subj;
  heads.forEach(function(h,k){put(ws,r,c0+k,h,{b:true,c:th.t,bg:th.bg,al:'c',wrap:true});});
  // 머리글 높이: 칸 너비로 접히는 줄 수까지 셈(한글 1자 ≈ 너비 1.9)
  var mx=Math.max.apply(null,heads.map(function(h,k){var w=Math.max(4,(ws.getColumn(c0+k).width||12)-1.5);
    return String(h).split('\n').reduce(function(n,seg){var u=0;for(var i=0;i<seg.length;i++)u+=seg.charCodeAt(i)>0x2e80?1.9:1;return n+Math.max(1,Math.ceil(u/w));},0);}));
  ws.getRow(r).height=mx>2?15*mx+3:mx>1?30:18;return r+1;}
function note(ws,r,text,c){var cell=ws.getCell(r,c||2);cell.value=text;cell.font={name:FONT,size:9,color:{argb:SUB}};cell.alignment={vertical:'middle'};return r+1;}
function setup(ws,widths){
  ws.views=[{showGridLines:false}];
  ws.properties.defaultRowHeight=17;
  for(var c=1;c<=40;c++){var col=ws.getColumn(c);col.width=widths[c]!=null?widths[c]:12;col.font={name:FONT,size:10};}
  ws.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.4,right:0.4,top:0.5,bottom:0.5,header:0.2,footer:0.2}};
}

// ── 반올림 수식(앱 applyAuto·bldRoundApply와 같은 규칙) ──
// pre: 'sisan'(공시지가기준법) | 'ga'(거래사례비교법). unit 'auto' = 값 자릿수 기준(유효숫자 3자리), 숫자 = 그 단위에서 반올림/절사
function roundF(expr,pre){
  var mode=(typeof sisanMode==='function')?sisanMode(pre):'round',el=document.getElementById((pre||'sisan')+'_unit'),u=el&&el.value;
  if(mode==='none')return 'ROUND('+expr+',0)';
  var fn=mode==='floor'?'ROUNDDOWN':'ROUND';
  if(u&&u!=='auto'){var d=Math.round(Math.log10((N(u)||10000)*10));return fn+'('+expr+','+(-d)+')';}
  return 'IF('+expr+'>0,'+fn+'('+expr+',2-INT(LOG10('+expr+'))),0)';
}
function bldRoundF(expr){
  var bs=g.BLD_STATE||{},m=bs._rMode||'none';if(m==='none')return expr;
  var fn=m==='floor'?'ROUNDDOWN':'ROUND';
  if(bs._rUnit&&bs._rUnit!=='auto'){var d=Math.round(Math.log10(N(bs._rUnit)*10));return fn+'('+expr+','+(-d)+')';}
  return 'IF('+expr+'>0,'+fn+'('+expr+',2-INT(LOG10('+expr+'))),0)';
}

// ── 시점수정 산출내역: 월별 지가변동률 항 → 수식·글 ──
async function timeDetail(regLabel,use,fromStr,toStr){
  var gd=parseYmd(S(fromStr).replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$1.$2.$3')),ed=parseYmd(toStr);
  if(!gd||!ed||!regLabel||!use)return null;
  try{
    if(!jbState.regs||!jbState.regs.length)await jbPrepare(null,ed.y*100+ed.mo);
    var reg=(jbState.regs||[]).find(function(x){return jbRegLabel(x)===regLabel;});
    if(!reg)return null;
    var terms=[];
    var f=await Promise.race([roneCumulative(reg,use,gd,ed,null,terms),sleep(20000).then(function(){throw new Error('시간 초과');})]);
    var parts=terms.map(function(t){return '(1+'+t.rate+'/100'+(t.n!=null?'*'+t.n+'/'+t.d:'')+')';});
    var txt=terms.map(function(t){
      if(t.cum)return ymTxt(t.ym)+'~'+ymTxt(t.toYm)+' 누계 '+t.rate+'%';
      if(t.extrap)return ymTxt(t.ym)+' 미공표 → '+ymTxt(t.fromYm)+' '+t.rate+'% × '+t.n+'/'+t.d;
      return ymTxt(t.ym)+' '+t.rate+'%'+(t.n!=null?' × '+t.n+'/'+t.d:'');}).join(' · ');
    return {factor:f,formula:parts.length?'ROUND('+parts.join('*')+',5)':'1',
      text:regLabel+' '+use+' ('+ymdShort(gd)+'~'+ymdShort(ed)+') : '+txt+' → Π(1+변동률) = '+f.toFixed(5)};
  }catch(e){console.warn('시점수정 산출내역',e);return null;}
}

// ── 위치도 캡처: 찍어 둔 게 있으면 그대로, 없으면 지금 배치 그대로 한 장(「이 탭」 공유) ──
async function mapShots(){
  var Sx=typeof mapShotStore==='function'?mapShotStore():{};
  if(Sx.wide||Sx.detail||Sx.xlsx)return Sx;
  if(!g.ArapMapShot||typeof showTab!=='function')return Sx;
  var back=g.CUR_TAB;
  try{
    showTab('jido');
    if(typeof mapFrameSet==='function')mapFrameSet(true);
    // 클릭 바로 다음이어야 화면 공유 창이 뜬다(사용자 동작 조건) — 지도는 공유 창을 고르는 사이에 그려진다
    Sx.xlsx=await g.ArapMapShot.capture(document.getElementById('mapFrame'));
  }catch(e){console.warn('위치도 캡처',e);Sx._err=(e&&e.name==='NotAllowedError')?'캡처 취소':(e&&e.message||String(e));}
  finally{try{if(typeof mapFrameSet==='function')mapFrameSet(false);if(back&&back!=='jido')showTab(back);}catch(e){}}
  return Sx;
}

// ═════════════════ 시트 1 — 개요 · 본건 토지 · 공시지가기준법 · 거래사례비교법 ═════════════════
async function sheet1(wb,ctx){
  var ws=wb.addWorksheet(SH.s1,{properties:{tabColor:{argb:'FF404040'}}});
  setup(ws,{1:2,2:11,3:20,4:12,5:15});
  var r=bigTitle(ws,1,'감정평가 산출 내역 — 토지',cgVal('ov_caseNo')+'  '+cgVal('ov_client'));
  var gs=g.GONGSI_RESULT||{rows:[]},ga=g.GEORAE_RESULT||{rows:[]};

  // 1) 감정평가 개요 — 라벨·값 두 쌍씩
  r=title(ws,r,'1. 감정평가 개요');
  var ov=[['접수번호','ov_caseNo'],['의뢰인','ov_client'],['소유자','ov_owner'],['평가구분','ov_kind'],['평가목적','ov_purpose'],['제출처','ov_submit'],
    ['기준가치','ov_value'],['기준시점 근거','ov_gijunBasis'],['기준시점','base_gijun','d'],['조사일','base_josa','d'],['공시기준일','base_gongsi','d'],['작성일','ov_writeDay','d'],
    ['의뢰일','ov_orderDay','d'],['감정평가 조건','ov_cond'],['탁상가','ov_deskPrice','w']];
  for(var k=0;k<ov.length;k+=2){
    [0,1].forEach(function(q){var it=ov[k+q];if(!it)return;var c0=2+q*3,v=cgVal(it[1]);
      put(ws,r,c0,it[0],{b:true,bg:TH.gray.bg,al:'c'});
      var cell;
      if(it[2]==='d'){var d=dt(v);cell=put(ws,r,c0+1,d||v,{fmt:NF.date,al:'c'});}
      else if(it[2]==='w')cell=put(ws,r,c0+1,N(v)||null,{fmt:NF.won});
      else cell=put(ws,r,c0+1,v,{al:'l'});
      ws.mergeCells(r,c0+1,r,c0+2);
      if(it[1]==='base_gijun')ctx.gijun=X(SH.s1,r,c0+1);
      if(it[1]==='ov_deskPrice')ctx.desk=X(SH.s1,r,c0+1);});
    r++;}
  r++;

  // 2) 본건 토지 (검정)
  r=title(ws,r,'2. 본건 토지',TH.subj);
  r=head(ws,r,2,['기호','소재지','지번','지목','용도지역','이용상황','도로교통','형상','지세','공부면적\n(㎡)','평가면적\n(㎡)','개별공시지가\n(원/㎡)','비고'],TH.subj);
  var landTop=r;ctx.landArea={};
  LANDS.forEach(function(L,i){
    var out=isOut(L),sub=isSub(L);
    put(ws,r,2,landNo(i),{b:true});put(ws,r,3,S(L['소재지']),{al:'l'});put(ws,r,4,S(L['지번']));
    ['지목','용도지역','이용상황','도로교통','형상','지세'].forEach(function(f,q){put(ws,r,5+q,S(L[f]));});
    put(ws,r,11,sub?null:(N(L['면적'])||null),{fmt:NF.area});
    put(ws,r,12,landArea(L)||null,{fmt:NF.area});
    put(ws,r,13,N(L['공시지가'])||null,{fmt:NF.won});
    put(ws,r,14,out?'감정평가 외':(sub?(subReason(L)||'나눈 줄'):(S(L['비고'])==='-'?'':S(L['비고']))),{al:'c'});
    ctx.landArea[i]=A(r,12);r++;});
  if(LANDS.length>1){put(ws,r,2,'합계',{b:true,bg:TH.gray.bg});ws.mergeCells(r,2,r,10);
    put(ws,r,11,{f:'SUM('+A(landTop,11)+':'+A(r-1,11)+')',v:gs.gongbuSize},{fmt:NF.area,b:true,bg:TH.gray.bg});
    put(ws,r,12,{f:'SUM('+A(landTop,12)+':'+A(r-1,12)+')',v:gs.size+(gs.outSize||0)},{fmt:NF.area,b:true,bg:TH.gray.bg});
    [13,14].forEach(function(c){put(ws,r,c,null,{bg:TH.gray.bg});});r++;}
  r++;

  // 3) 공시지가기준법
  r=title(ws,r,'3. 공시지가기준법');
  // 3-1 비교표준지 (파랑)
  r=title(ws,r,'3-1. 비교표준지',TH.std);
  r=head(ws,r,2,['기호','소재지','지번','지목','용도지역','이용상황','도로교통','형상','지세','면적(㎡)','공시지가\n(원/㎡)','지대'],TH.std);
  ctx.stdPrice={};
  var stdsUsed=[];gs.rows.forEach(function(x){if(!x.out&&stdsUsed.indexOf(x.stdIdx)<0)stdsUsed.push(x.stdIdx);});
  STDS.forEach(function(Sd,j){if(stdsUsed.indexOf(j)<0&&Sd.off)return;
    put(ws,r,2,String.fromCharCode(65+j),{b:true,c:TH.std.t});put(ws,r,3,S(Sd['소재지']),{al:'l'});put(ws,r,4,S(Sd['지번']));
    ['지목','용도지역','이용상황','도로교통','형상','지세'].forEach(function(f,q){put(ws,r,5+q,S(Sd[f]));});
    put(ws,r,11,N(Sd['면적'])||null,{fmt:NF.area});put(ws,r,12,N(Sd['공시지가'])||null,{fmt:NF.won});put(ws,r,13,stdDaegu(j));
    ctx.stdPrice[j]=A(r,12);r++;});
  r=note(ws,r,'공시기준일 '+cgVal('base_gongsi')+' · 표준지 공시지가 기준');r++;

  // 3-2 시점수정 — 표준지·사례 모두 이 표 한 곳(산출내역은 칸 안에, 넘치지 않게)
  r=title(ws,r,'3-2. 시점수정 (지가변동률)',TH.std,'시점수정치 칸의 수식이 산출내역(월별 변동률 곱) — 오른쪽 글 칸에도 같은 내역');
  r=head(ws,r,2,['구분','지역','용도지역','기간','변동률(%)','시점수정치','산출내역'],TH.std);
  ctx.time={};
  var timeJobs=[];
  // 표준지
  stdsUsed.forEach(function(j){var Sd=STDS[j]||{},J=Sd.jb||{},multi=stdJbOn()&&has(J.factor);
    timeJobs.push({key:'s'+j,label:'표준지 '+String.fromCharCode(65+j),th:TH.std,reg:multi?J.reg:cgVal('jb_region'),use:multi?J.use:cgVal('jb_use'),
      from:cgVal('base_gongsi'),to:cgVal('base_gijun'),used:stdTimeOf(j)});});
  // 그 밖의 요인 사례
  ctx.pairs=(typeof etcPairsUsed==='function')?etcPairsUsed(gs.rows):[];
  ctx.pairs.forEach(function(p){var c=p.type==='t'?TRADES[p.idx]:APPRS[p.idx];if(!c)return;
    p.res=etcPairResult({type:p.type,idx:p.idx,c:c},p.std);
    var key=p.type+p.idx;if(timeJobs.some(function(x){return x.key===key;}))return;
    var m=c.timeMeta||{};
    timeJobs.push({key:key,label:caseLabel(p.type,p.idx),th:p.type==='t'?TH.trade:TH.appr,reg:m.reg,use:m.use,from:p.type==='t'?c.date:c.base,to:cgVal('base_gijun'),used:p.res.time});});
  // 거래사례비교법 사례
  (ga.rows||[]).forEach(function(x){if(x.out||x.caseIdx==null||x.caseIdx<0)return;var key='t'+x.caseIdx,c=TRADES[x.caseIdx];if(!c)return;
    if(timeJobs.some(function(y){return y.key===key;}))return;var m=c.timeMeta||{};
    timeJobs.push({key:key,label:caseLabel('t',x.caseIdx),th:TH.trade,reg:m.reg,use:m.use,from:c.date,to:cgVal('base_gijun'),used:x.time});});
  for(var q=0;q<timeJobs.length;q++){var J0=timeJobs[q];
    var det=await timeDetail(J0.reg,J0.use,J0.from,J0.to);
    put(ws,r,2,J0.label,{b:true,c:J0.th.t});put(ws,r,3,S(J0.reg),{al:'l'});put(ws,r,4,S(J0.use));
    put(ws,r,5,(S(J0.from).replace(/-/g,'.')+'~'+S(J0.to).replace(/-/g,'.')).replace(/(^|~)20(\d\d)/g,'$1$2'));
    var useAuto=det&&f5(det.factor)===f5(J0.used);
    put(ws,r,7,useAuto?{f:det.formula,v:+f5(det.factor)}:(+J0.used||1),{fmt:NF.f5,b:true,note:useAuto?null:('직접 입력값'+(det?' (자동 계산 '+det.factor.toFixed(5)+')':''))});
    put(ws,r,6,{f:'('+A(r,7)+'-1)*100',v:((+J0.used||1)-1)*100},{fmt:'0.000'});
    put(ws,r,8,det?det.text:(useAuto?'':'지가변동률 자료로 산출내역을 만들지 못함 — 시점수정치는 앱 값'),{al:'l',wrap:true,c:'FF404040'});
    ws.mergeCells(r,8,r,16);ws.getRow(r).height=17;   // 줄바꿈 칸 + 높이 고정 = 칸 안에만(넘치지 않음)
    ctx.time[J0.key]=A(r,7);r++;}
  r=note(ws,r,'지역요인 1.000 (비교표준지·사례가 본건과 같은 인근지역)');r++;

  // 3-3 개별요인 비교 — 본건 vs 표준지
  r=title(ws,r,'3-3. 개별요인 비교 (본건 / 표준지)',TH.std);
  r=facTable(ws,r,gs.rows,'gf',ctx,TH.std);
  r++;

  // 3-4 그 밖의 요인 — 평가사례 목록(초록) + 산정
  if(APPRS.some(function(a){return typeof apprHasData==='function'?apprHasData(a):true;})){
    r=title(ws,r,'3-4. 평가사례',TH.appr);
    r=head(ws,r,2,['기호','소재지','용도지역','지목','이용상황','도로교통','단가(원/㎡)','기준시점','평가목적','비고'],TH.appr);
    ctx.apprUnit={};
    APPRS.forEach(function(a,i){if(typeof apprHasData==='function'&&!apprHasData(a))return;
      var used=ctx.pairs.some(function(p){return p.type==='a'&&p.idx===i;});
      put(ws,r,2,S(a.no)||String(i+1),{b:true,c:TH.appr.t});put(ws,r,3,S(a.loc),{al:'l'});put(ws,r,4,S(a.use));put(ws,r,5,S(a.jimok));
      put(ws,r,6,S(a.cond));put(ws,r,7,S(a.road));put(ws,r,8,N(a.unit)||null,{fmt:NF.won});
      var bd0=dt(a.base);put(ws,r,9,bd0||S(a.base),{fmt:NF.date,al:'c'});put(ws,r,10,S(a.purp));put(ws,r,11,used?'그 밖의 요인':S(a.memo),{c:used?TH.appr.t:'FF000000',b:used});
      ctx.apprUnit[i]=A(r,8);r++;});
    r++;}
  // 거래사례 표는 4장에 있지만, 그 밖의 요인에 거래사례를 쓰면 단가를 참조해야 하므로 먼저 표를 그릴 자리를 정해 둔다 → 뒤에서 채운 뒤 수식은 문자열로(앞 참조 가능)
  ctx.tradeRows={};var tradeList=TRADES.map(function(c,i){return {c:c,i:i};}).filter(function(x){return tradeHasData(x.c);});
  // 그 밖의 요인 산정
  if(ctx.pairs.length){
    r=title(ws,r,'3-5. 그 밖의 요인 보정',TH.appr,'사례 기준 표준지가액 ÷ 표준지 현재가액 → 셋째 자리 절사');
    ctx.etcCell={};
    // 거래사례 단가 칸 위치를 미리 계산(4-1 표 행 번호) — 아래 tradeTableStart에서 같은 순서로 쓴다
    ctx.pairs.forEach(function(p){
      var res=p.res,th=p.type==='t'?TH.trade:TH.appr,tag=caseLabel(p.type,p.idx)+' ↔ 표준지 '+String.fromCharCode(65+p.std);
      r=head(ws,r,2,['구분','단가(원/㎡)','사정보정','시점수정','지역요인','가로','접근','환경','획지','행정','기타','개별요인','산출가액(원/㎡)'],th);
      // 사례 줄
      var r1=r,sl=facSlots(stdDaegu(p.std));
      put(ws,r,2,tag.split(' ↔ ')[0],{b:true,c:th.t});
      var srcRef=p.type==='a'?(ctx.apprUnit&&ctx.apprUnit[p.idx]):null;
      var srcAuto=p.type==='t'?tradeCalc(TRADES[p.idx]).landUnit:leadNum(APPRS[p.idx].unit);
      if(p.type==='t')ctx.pendTrade=(ctx.pendTrade||[]).concat([{r:r,c:3,k:p.idx,v:res.source,auto:srcAuto}]);
      put(ws,r,3,(srcRef&&same(res.source,srcAuto))?{f:srcRef,v:res.source}:res.source,{fmt:NF.won,note:same(res.source,srcAuto)?null:'직접 입력값'});
      put(ws,r,4,res.sajeong,{fmt:NF.f3});
      var tk=ctx.time[p.type+p.idx];put(ws,r,5,tk?{f:tk,v:res.time}:res.time,{fmt:NF.f5});
      put(ws,r,6,res.area,{fmt:NF.f3});
      for(var q2=0;q2<6;q2++){var on=sl.indexOf(q2)>=0;put(ws,r,7+q2,on?N(res.factors[q2])||1:'-',{fmt:NF.f3});}
      var prodCells=sl.map(function(q3){return A(r,7+q3);}).join(',');
      var indAuto=facProduct(res.factors,stdDaegu(p.std));
      put(ws,r,13,same(res.individual,indAuto,1e-9)?{f:'ROUND(PRODUCT('+prodCells+'),3)',v:res.individual}:res.individual,{fmt:NF.f3});
      put(ws,r,14,same(res.out1,res.source*res.sajeong*res.time*res.area*res.individual,0.01)?{f:A(r,3)+'*'+A(r,4)+'*'+A(r,5)+'*'+A(r,6)+'*'+A(r,13),v:res.out1}:res.out1,{fmt:NF.won,b:true});
      r++;
      // 표준지 줄
      var r2=r;put(ws,r,2,'표준지 '+String.fromCharCode(65+p.std),{b:true,c:TH.std.t});
      put(ws,r,3,ctx.stdPrice[p.std]&&same(res.price,N((STDS[p.std]||{})['공시지가']))?{f:ctx.stdPrice[p.std],v:res.price}:res.price,{fmt:NF.won});
      put(ws,r,4,res.stdSajeong,{fmt:NF.f3});
      var sk=ctx.time['s'+p.std];put(ws,r,5,sk&&same(res.stdTime,stdTimeOf(p.std),1e-9)?{f:sk,v:res.stdTime}:res.stdTime,{fmt:NF.f5});
      put(ws,r,6,res.stdArea,{fmt:NF.f3});
      for(var q4=7;q4<=12;q4++)put(ws,r,q4,'',{});
      ws.mergeCells(r,7,r,12);
      put(ws,r,13,res.stdIndividual,{fmt:NF.f3});
      put(ws,r,14,same(res.out2,res.price*res.stdTime*res.stdSajeong*res.stdArea*res.stdIndividual,0.01)?{f:A(r,3)+'*'+A(r,4)+'*'+A(r,5)+'*'+A(r,6)+'*'+A(r,13),v:res.out2}:res.out2,{fmt:NF.won,b:true});
      r++;
      // 비교치·결정
      put(ws,r,2,'비교치',{b:true,bg:TH.gray.bg});
      put(ws,r,3,{f:'IF('+A(r2,14)+'>0,ROUNDDOWN('+A(r1,14)+'/'+A(r2,14)+'+1E-9,2),0)',v:res.ratio},{fmt:NF.f2,b:true});
      put(ws,r,4,'결정 보정치',{b:true,bg:TH.gray.bg});
      var autoDec=same(res.decide,res.ratio,1e-9);
      put(ws,r,5,autoDec?{f:A(r,3),v:res.decide}:res.decide,{fmt:NF.f2,b:true,note:autoDec?null:'평가사 결정값 (산출 비교치 '+res.ratio.toFixed(2)+')'});
      put(ws,r,6,'적용 기호 '+p.rows.map(function(x){return rowNo(x);}).join(', '),{al:'l',c:SUB,border:false});
      ctx.etcCell[p.type+p.idx+'|'+p.std]=A(r,5);
      r++;
      if(has(res.opinion)){put(ws,r,2,'비교 의견',{b:true,bg:TH.gray.bg});put(ws,r,3,res.opinion,{al:'l',wrap:true});ws.mergeCells(r,3,r,14);ws.getRow(r).height=30;r++;}
      r++;});
  }

  // 3-6 시산가액
  r=title(ws,r,'3-6. 공시지가기준법 시산가액',TH.std,'산출단가 = 공시지가 × 시점수정 × 지역요인 × 개별요인 × 그 밖의 요인');
  r=head(ws,r,2,['기호','비교표준지','공시지가\n(원/㎡)','시점수정','지역요인','개별요인','그 밖의\n요인','산출단가\n(원/㎡)','결정단가\n(원/㎡)','면적(㎡)','시산가액(원)'],TH.std);
  var gTop=r;ctx.gsApply={};
  gs.rows.forEach(function(x){
    put(ws,r,2,rowNo(x.key),{b:true});
    if(x.out){put(ws,r,3,'감정평가 외',{c:SUB});ws.mergeCells(r,3,r,10);put(ws,r,11,x.size||null,{fmt:NF.area});put(ws,r,12,null);r++;return;}
    put(ws,r,3,String.fromCharCode(65+x.stdIdx),{c:TH.std.t,b:true});
    var pr=ctx.stdPrice[x.stdIdx];put(ws,r,4,pr&&same(x.price,N((STDS[x.stdIdx]||{})['공시지가']))?{f:pr,v:x.price}:x.price,{fmt:NF.won});
    var tk=ctx.time['s'+x.stdIdx];put(ws,r,5,tk&&same(x.time,stdTimeOf(x.stdIdx),1e-9)?{f:tk,v:x.time}:x.time,{fmt:NF.f5});
    put(ws,r,6,x.area||1,{fmt:NF.f3});
    var fk=ctx.gf&&ctx.gf[x.key];put(ws,r,7,fk?{f:fk,v:x.individual}:x.individual,{fmt:NF.f3});
    var ek=ctx.etcCell&&ctx.etcCell[x.etcKey+'|'+x.stdIdx];put(ws,r,8,ek?{f:ek,v:x.etc}:x.etc,{fmt:NF.f2});
    put(ws,r,9,{f:A(r,4)+'*'+A(r,5)+'*'+A(r,6)+'*'+A(r,7)+'*'+A(r,8),v:x.calculated},{fmt:NF.won});
    var autoA=applyAuto(x.calculated);
    put(ws,r,10,same(x.apply,autoA)?{f:roundF(A(r,9),'sisan'),v:x.apply}:x.apply,{fmt:NF.won,b:true,note:same(x.apply,autoA)?null:'평가사 결정단가 (자동 '+autoA.toLocaleString('ko-KR')+')'});
    var la=typeof x.key==='number'&&ctx.landArea[x.key];put(ws,r,11,la&&same(x.size,landArea(LANDS[x.key]),1e-6)?{f:la,v:x.size}:x.size,{fmt:NF.area});
    put(ws,r,12,{f:A(r,10)+'*'+A(r,11),v:x.total},{fmt:NF.won});
    ctx.gsApply[x.key]=A(r,10);r++;});
  put(ws,r,2,'합계',{b:true,bg:TH.std.bg,c:TH.std.t});ws.mergeCells(r,2,r,10);
  put(ws,r,11,{f:'SUMIF('+A(gTop,12)+':'+A(r-1,12)+',"<>",'+A(gTop,11)+':'+A(r-1,11)+')',v:gs.size},{fmt:NF.area,b:true,bg:TH.std.bg});
  put(ws,r,12,{f:'SUM('+A(gTop,12)+':'+A(r-1,12)+')',v:gs.total},{fmt:NF.won,b:true,bg:TH.std.bg,c:TH.std.t});
  ctx.gsTotal=X(SH.s1,r,12);ctx.gsSize=X(SH.s1,r,11);r+=2;

  // 4) 거래사례비교법
  r=title(ws,r,'4. 거래사례비교법');
  r=title(ws,r,'4-1. 거래사례',TH.trade,'토지단가 = (거래금액 − 건물금액) ÷ 토지면적, 원 미만 절사 · 건물단가 = 재조달원가 × 잔존연수 ÷ 내용연수');
  r=head(ws,r,2,['기호','소재지','용도지역','지목','도로','거래일자','거래금액(원)','토지면적\n(㎡)','건물면적\n(㎡)','구조','사용승인일','재조달원가\n(원/㎡)','내용\n연수','경과\n연수','잔존\n연수','건물단가\n(원/㎡)','건물금액(원)','토지금액(원)','토지단가\n(원/㎡)','비고'],TH.trade);
  var used=typeof usedCases==='function'?usedCases().t||{}:{};
  tradeList.forEach(function(x){var c=x.c,i=x.i,cal=tradeCalc(c),lo=!!c.landOnly;
    put(ws,r,2,'#'+(i+1),{b:true,c:TH.trade.t});put(ws,r,3,S(c.loc),{al:'l'});put(ws,r,4,S(c.use));put(ws,r,5,S(c.jimok));put(ws,r,6,S(c.road));
    var d1=dt(c.date),d0=dt(c.appr);
    put(ws,r,7,d1||S(c.date),{fmt:NF.date,al:'c'});put(ws,r,8,N(c.total)||null,{fmt:NF.won});
    put(ws,r,9,N(c.landA)||null,{fmt:NF.area});put(ws,r,10,lo?null:(N(c.bldA)||null),{fmt:NF.area});put(ws,r,11,lo?'':S(c.struct));
    put(ws,r,12,lo?null:(d0||S(c.appr)||null),{fmt:NF.date,al:'c'});
    put(ws,r,13,lo?null:(N(c.reCost)||null),{fmt:NF.won});put(ws,r,14,lo?null:(N(c.life)||null),{fmt:NF.int});
    if(lo){[15,16,17,18].forEach(function(cc){put(ws,r,cc,0,{fmt:NF.won,c:SUB});});}
    else{
      put(ws,r,15,(d0&&d1)?{f:'DATEDIF('+A(r,12)+','+A(r,7)+',"Y")',v:cal.elapsed}:(cal.elapsed==null?null:cal.elapsed),{fmt:NF.int});
      var restAuto=manualNum(c.rest)?null:true;
      put(ws,r,16,restAuto?{f:'IF('+A(r,14)+'>0,MAX('+A(r,14)+'-'+A(r,15)+',0),0)',v:cal.rest}:cal.rest,{fmt:NF.int,note:restAuto?null:'직접 입력값'});
      put(ws,r,17,manualNum(c.bldUnit)?cal.bldUnit:{f:'IF('+A(r,14)+'>0,ROUND('+A(r,13)+'*'+A(r,16)+'/'+A(r,14)+',0),0)',v:cal.bldUnit},{fmt:NF.won,note:manualNum(c.bldUnit)?'직접 입력값':null});
      put(ws,r,18,manualNum(c.bldAmt)?cal.bldAmt:{f:A(r,17)+'*'+A(r,10),v:cal.bldAmt},{fmt:NF.won,note:manualNum(c.bldAmt)?'직접 입력값':null});
    }
    put(ws,r,19,manualNum(c.landAmt)?cal.landAmt:{f:A(r,8)+'-'+A(r,18),v:cal.landAmt},{fmt:NF.won,note:manualNum(c.landAmt)?'직접 입력값':null});
    put(ws,r,20,manualNum(c.landUnit)?cal.landUnit:{f:'IF('+A(r,9)+'>0,TRUNC('+A(r,19)+'/'+A(r,9)+'),0)',v:cal.landUnit},{fmt:NF.won,b:true,note:manualNum(c.landUnit)?'직접 입력값':null});
    var tags=[];if(i===GA.idx)tags.push('선정');if(lo)tags.push('토지만');if(ETC.type==='t'&&ETC.idx===i)tags.push('그 밖의 요인');
    put(ws,r,21,tags.join(' · '),{b:i===GA.idx,c:i===GA.idx?TH.trade.t:'FF000000'});
    ctx.tradeRows[i]=A(r,20);r++;});
  // 그 밖의 요인에서 거래사례 단가를 쓴 칸 → 이제 위치를 알았으니 수식으로
  (ctx.pendTrade||[]).forEach(function(p){var ref=ctx.tradeRows[p.k];if(ref&&same(p.v,p.auto))put(ws,p.r,p.c,{f:ref,v:p.v},{fmt:NF.won});});
  r++;
  r=title(ws,r,'4-2. 개별요인 비교 (본건 / 거래사례)',TH.trade);
  r=facTable(ws,r,ga.rows||[],'gaf',ctx,TH.trade);
  r++;
  r=title(ws,r,'4-3. 거래사례비교법 시산가액',TH.trade,'산정단가 = 사례 토지단가 × 사정보정 × 시점수정 × 지역요인 × 개별요인');
  r=head(ws,r,2,['기호','거래사례','토지단가\n(원/㎡)','사정보정','시점수정','지역요인','개별요인','산정단가\n(원/㎡)','적용단가\n(원/㎡)','면적(㎡)','시산가액(원)'],TH.trade);
  var tTop=r;ctx.gaApply={};
  (ga.rows||[]).forEach(function(x){
    put(ws,r,2,rowNo(x.key),{b:true});
    if(x.out){put(ws,r,3,'감정평가 외',{c:SUB});ws.mergeCells(r,3,r,10);put(ws,r,11,x.size||null,{fmt:NF.area});put(ws,r,12,null);r++;return;}
    put(ws,r,3,'#'+(x.caseIdx+1),{b:true,c:TH.trade.t});
    var tu=ctx.tradeRows[x.caseIdx];put(ws,r,4,tu?{f:tu,v:x.source}:x.source,{fmt:NF.won});
    put(ws,r,5,x.sajeong,{fmt:NF.f3});
    var tk=ctx.time['t'+x.caseIdx];put(ws,r,6,tk?{f:tk,v:x.time}:x.time,{fmt:NF.f5});
    put(ws,r,7,x.area,{fmt:NF.f3});
    var fk=ctx.gaf&&ctx.gaf[x.key];put(ws,r,8,fk?{f:fk,v:x.individual}:x.individual,{fmt:NF.f3});
    put(ws,r,9,{f:A(r,4)+'*'+A(r,5)+'*'+A(r,6)+'*'+A(r,7)+'*'+A(r,8),v:x.calculated},{fmt:NF.won});
    var autoA=applyAuto(x.calculated,'ga');
    put(ws,r,10,same(x.apply,autoA)?{f:roundF(A(r,9),'ga'),v:x.apply}:x.apply,{fmt:NF.won,b:true,note:same(x.apply,autoA)?null:'평가사 결정단가 (자동 '+autoA.toLocaleString('ko-KR')+')'});
    var la=typeof x.key==='number'&&ctx.landArea[x.key];put(ws,r,11,la&&same(x.size,landArea(LANDS[x.key]),1e-6)?{f:la,v:x.size}:x.size,{fmt:NF.area});
    put(ws,r,12,{f:A(r,10)+'*'+A(r,11),v:x.total},{fmt:NF.won});
    ctx.gaApply[x.key]=A(r,10);r++;});
  put(ws,r,2,'합계',{b:true,bg:TH.trade.bg,c:TH.trade.t});ws.mergeCells(r,2,r,10);
  put(ws,r,11,{f:'SUMIF('+A(tTop,12)+':'+A(r-1,12)+',"<>",'+A(tTop,11)+':'+A(r-1,11)+')',v:gs.size},{fmt:NF.area,b:true,bg:TH.trade.bg});
  put(ws,r,12,{f:'SUM('+A(tTop,12)+':'+A(r-1,12)+')',v:ga.total||0},{fmt:NF.won,b:true,bg:TH.trade.bg,c:TH.trade.t});
  ctx.gaTotal=X(SH.s1,r,12);r++;
  // 공시지가기준법 단가 칸·거래사례비교법 단가 칸을 다른 시트에서 참조할 수 있게 시트 이름 붙여 둔다
  Object.keys(ctx.gsApply).forEach(function(k){ctx.gsApply[k]=SH.s1+'!'+ctx.gsApply[k];});
  Object.keys(ctx.gaApply).forEach(function(k){ctx.gaApply[k]=SH.s1+'!'+ctx.gaApply[k];});
  ws.getColumn(3).width=20;ws.getColumn(2).width=11;
}

// 개별요인 표 — 평가 줄마다 6조건(지대에 없는 조건은 '-'), 계 = ROUND(곱,3)
function facTable(ws,r,rows,kind,ctx,th){
  var store=ctx[kind]={};
  r=head(ws,r,2,['기호',kind==='gf'?'표준지':'거래사례','지대','가로','접근','환경\n(자연)','획지','행정','기타','계','비교 의견'],th);
  rows.forEach(function(x){if(x.out)return;
    var L=(typeof rowObj==='function')?rowObj(x.key):LANDS[x.key];if(!L)return;
    var d=kind==='gf'?stdDaegu(x.stdIdx):landDaegu(L),sl=facSlots(d),f=x.factors||[];
    put(ws,r,2,rowNo(x.key),{b:true});
    put(ws,r,3,kind==='gf'?String.fromCharCode(65+x.stdIdx):'#'+(x.caseIdx+1),{b:true,c:th.t});put(ws,r,4,d);
    for(var q=0;q<6;q++){var on=sl.indexOf(q)>=0;put(ws,r,5+q,on?(N(f[q])||1):'-',{fmt:NF.f3});}
    var cells=sl.map(function(q){return A(r,5+q);}).join(',');
    put(ws,r,11,{f:'ROUND(PRODUCT('+cells+'),3)',v:x.individual},{fmt:NF.f3,b:true});
    var op=kind==='gf'?S(L.gop):S(L.gaop);
    put(ws,r,12,op,{al:'l',wrap:true,c:'FF404040'});ws.mergeCells(r,12,r,20);ws.getRow(r).height=op.length>70?30:17;
    store[x.key]=A(r,11);r++;});
  return r;
}

// ═════════════════ 시트 2 — 건물평가 ═════════════════
function sheet2(wb,ctx){
  var ws=wb.addWorksheet(SH.s2,{properties:{tabColor:{argb:'FF404040'}}});
  setup(ws,{1:2,2:9,3:9,4:16,5:16});
  var r=bigTitle(ws,1,'감정평가 산출 내역 — 건물',cgVal('ov_caseNo')+'  '+cgVal('ov_client'));
  var br=g.BLD_RESULT||{rows:[]},obs=!!br.observed;
  r=title(ws,r,'1. 건물 개요',TH.subj);
  var bt=[['구조','bt_strct'],['주용도','bt_purps'],['층수(지상/지하)','bt_flrs'],['사용승인일','bt_useApr'],['지붕','bt_roof'],['도로명주소','bt_roadAddr']];
  for(var k=0;k<bt.length;k+=2){[0,1].forEach(function(q){var it=bt[k+q];if(!it)return;var c0=2+q*4;
    put(ws,r,c0,it[0],{b:true,bg:TH.gray.bg});ws.mergeCells(r,c0,r,c0+1);put(ws,r,c0+2,cgVal(it[1]),{al:'l'});ws.mergeCells(r,c0+2,r,c0+3);});r++;}
  put(ws,r,2,'기준시점',{b:true,bg:TH.gray.bg});ws.mergeCells(r,2,r,3);put(ws,r,4,{f:ctx.gijun,v:dt(cgVal('base_gijun'))},{fmt:NF.date,al:'c'});ws.mergeCells(r,4,r,5);
  var gijunCell=A(r,4,true);r+=2;
  r=title(ws,r,'2. 원가법 — 층별 평가',TH.subj,'잔가율 = (내용연수 − 경과연수) ÷ 내용연수 · 적용단가 = 재조달원가 × 잔가율'+((g.BLD_STATE||{})._rMode&&(g.BLD_STATE||{})._rMode!=='none'?' (반올림 규칙 앱과 같게)':''));
  var heads=['동','층','용도','구조','공부면적\n(㎡)','적용면적\n(㎡)','사용승인일','재조달원가\n(원/㎡)','내용\n연수','경과\n연수'].concat(obs?['유효\n경과연수']:[]).concat(['잔가율','적용단가\n(원/㎡)','금액(원)']);
  r=head(ws,r,2,heads,TH.subj);
  var top=r,cA=obs?13:12;   // 잔가율 열
  br.rows.forEach(function(x){var d=x.data||{};
    put(ws,r,2,S(d['동']));put(ws,r,3,S(d['층별'])+(d._merged?' 외':'')+(x.split||x.ext?' (증축)':''));put(ws,r,4,S(d['용도']),{al:'l'});put(ws,r,5,S(d['구조']),{al:'l'});
    put(ws,r,6,x.gongbu||null,{fmt:NF.area});
    if(x.out){put(ws,r,7,null);put(ws,r,8,'감정평가 외',{c:SUB});ws.mergeCells(r,8,r,cA+2);r++;return;}
    put(ws,r,7,x.size||null,{fmt:NF.area});
    var ad=dt(bldAprOf(d));put(ws,r,8,ad||S(bldAprOf(d)),{fmt:NF.date,al:'c'});
    put(ws,r,9,x.reCost||null,{fmt:NF.won});put(ws,r,10,x.life,{fmt:NF.int});
    put(ws,r,11,ad?{f:'DATEDIF('+A(r,8)+','+gijunCell+',"Y")',v:x.elapsed}:x.elapsed,{fmt:NF.int});
    var ageRef=A(r,11);
    if(obs){put(ws,r,12,x.eff,{fmt:NF.int,note:'유효경과연수(관찰감가)'});ageRef=A(r,12);}
    put(ws,r,cA,{f:'IF('+A(r,10)+'>0,MAX(0,'+A(r,10)+'-MIN('+ageRef+','+A(r,10)+'))/'+A(r,10)+',0)',v:x.ratio},{fmt:'0.0000'});
    put(ws,r,cA+1,{f:bldRoundF(A(r,9)+'*'+A(r,cA)),v:x.apply},{fmt:NF.won,b:true});
    put(ws,r,cA+2,{f:A(r,cA+1)+'*'+A(r,7),v:x.total},{fmt:NF.won});
    r++;});
  put(ws,r,2,'건물가액 합계',{b:true,bg:TH.gray.bg});ws.mergeCells(r,2,r,5);
  put(ws,r,6,{f:'SUM('+A(top,6)+':'+A(r-1,6)+')',v:br.gongbuSize||0},{fmt:NF.area,b:true,bg:TH.gray.bg});
  put(ws,r,7,{f:'SUM('+A(top,7)+':'+A(r-1,7)+')',v:br.size||0},{fmt:NF.area,b:true,bg:TH.gray.bg});
  for(var c=8;c<=cA+1;c++)put(ws,r,c,null,{bg:TH.gray.bg});
  put(ws,r,cA+2,{f:'SUM('+A(top,cA+2)+':'+A(r-1,cA+2)+')',v:br.total||0},{fmt:NF.won,b:true,bg:TH.gray.bg});
  ctx.bldTotal=X(SH.s2,r,cA+2);ctx.bldSize=X(SH.s2,r,7);r+=2;
  // 동별 소계(화면과 같게) — 수식
  if((g.BLD_SUBTOTALS||[]).length>1){
    r=title(ws,r,'동별 소계',TH.subj);r=head(ws,r,2,['동','면적(㎡)','금액(원)'],TH.subj);
    g.BLD_SUBTOTALS.forEach(function(s){put(ws,r,2,s.dong||'동 없음');
      put(ws,r,3,{f:'SUMIF('+A(top,2)+':'+A(top+br.rows.length-1,2)+','+A(r,2)+','+A(top,7)+':'+A(top+br.rows.length-1,7)+')',v:s.size},{fmt:NF.area});
      put(ws,r,4,{f:'SUMIF('+A(top,2)+':'+A(top+br.rows.length-1,2)+','+A(r,2)+','+A(top,cA+2)+':'+A(top+br.rows.length-1,cA+2)+')',v:s.total},{fmt:NF.won});r++;});r++;}
  // 재조달원가 근거
  var rows=S(cgVal('op_costRows')).split(/\n/).filter(Boolean).map(function(l){return l.split('\t');});
  if(rows.length){
    r=title(ws,r,'3. 재조달원가 참고',TH.subj,S(cgVal('op_costSource')));
    r=head(ws,r,2,['번호','용도','구조','급수','표준단가\n(원/㎡)','내용연수','범위'],TH.subj);
    rows.forEach(function(a){put(ws,r,2,S(a[0]));put(ws,r,3,S(a[1]));put(ws,r,4,S(a[2]),{al:'l'});ws.getCell(r,4).alignment={horizontal:'left',vertical:'middle',indent:1};
      put(ws,r,5,S(a[3]));put(ws,r,6,N(a[4])||null,{fmt:NF.won});put(ws,r,7,N(a[5])||null,{fmt:NF.int});put(ws,r,8,S(a[6]));r++;});
    if(has((g.BLD_STATE||{})._note)){r=note(ws,r,S(g.BLD_STATE._note));}
  }
}

// ═════════════════ 시트 3 — 시산가액 ═════════════════
function sheet3(wb,ctx){
  var ws=wb.addWorksheet(SH.s3,{properties:{tabColor:{argb:'FF404040'}}});
  setup(ws,{1:2,2:22,3:14,4:16,5:16,6:16,7:16,8:16,9:12});
  var r=bigTitle(ws,1,'시산가액 및 감정평가액',cgVal('ov_caseNo')+'  '+cgVal('ov_client'));
  var gs=g.GONGSI_RESULT||{rows:[]},ga=g.GEORAE_RESULT||{rows:[]},D=g.LAND_DECIDED,br=g.BLD_RESULT||{};
  var landOnly=typeof LAND_ONLY!=='undefined'&&LAND_ONLY,bldOnly=typeof BLD_ONLY!=='undefined'&&BLD_ONLY;
  var landRef=null,bldRef=null;
  if(!bldOnly){
    r=title(ws,r,'1. 토지 시산가액 비교',TH.subj);
    r=head(ws,r,2,['구분','면적(㎡)','시산가액(원)','공시지가기준법\n대비'],TH.subj);
    put(ws,r,2,'공시지가기준법',{b:true,c:TH.std.t});put(ws,r,3,{f:ctx.gsSize,v:gs.size},{fmt:NF.area});put(ws,r,4,{f:ctx.gsTotal,v:gs.total},{fmt:NF.won,b:true});put(ws,r,5,'-');var ra=r;r++;
    put(ws,r,2,'거래사례비교법',{b:true,c:TH.trade.t});put(ws,r,3,{f:ctx.gsSize,v:gs.size},{fmt:NF.area});put(ws,r,4,{f:ctx.gaTotal,v:ga.total||0},{fmt:NF.won,b:true});
    put(ws,r,5,{f:'IF('+A(ra,4)+'>0,'+A(r,4)+'/'+A(ra,4)+'-1,"")',v:gs.total?(ga.total||0)/gs.total-1:null},{fmt:'+0.00%;-0.00%;0.00%'});var rb=r;r+=2;
    // 필지별 단가 비교 (+ 가중평균 결정)
    r=title(ws,r,'2. 토지 단가 비교 및 토지감정평가액 결정',TH.subj,D?('가중평균 — 공시지가기준법 '+D.wa+'% · 거래사례비교법 '+D.wb+'%'):'공시지가기준법 시산가액을 토지감정평가액으로 (거래사례비교법은 합리성 검토)');
    var wRow=null;
    if(D){put(ws,r,2,'가중치(공시)',{b:true,bg:TH.gray.bg});put(ws,r,3,D.wa/100,{fmt:'0%',b:true});put(ws,r,4,'가중치(거래)',{b:true,bg:TH.gray.bg});
      put(ws,r,5,{f:'1-'+A(r,3),v:D.wb/100},{fmt:'0%',b:true});wRow=r;r++;}
    r=head(ws,r,2,['기호','면적(㎡)','공시지가기준법\n적용단가','거래사례비교법\n적용단가','격차율','결정단가\n(원/㎡)','금액(원)'],TH.subj);
    var top=r;
    gs.rows.forEach(function(x){if(x.out)return;
      var y=(ga.rows||[]).find(function(z){return z.key===x.key&&!z.out;}),dr=D?D.rows.find(function(z){return z.key===x.key;}):null;
      put(ws,r,2,rowNo(x.key),{b:true});put(ws,r,3,x.size,{fmt:NF.area});
      var gref=ctx.gsApply[x.key],aref=y&&ctx.gaApply[x.key];
      put(ws,r,4,gref?{f:"'"+gref.replace('!',"'!"),v:x.apply}:x.apply,{fmt:NF.won,c:TH.std.t});
      put(ws,r,5,y?(aref?{f:"'"+aref.replace('!',"'!"),v:y.apply}:y.apply):null,{fmt:NF.won,c:TH.trade.t});
      put(ws,r,6,y?{f:'IF('+A(r,4)+'>0,'+A(r,5)+'/'+A(r,4)+'-1,"")',v:x.apply?y.apply/x.apply-1:null}:null,{fmt:'+0.00%;-0.00%;0.00%'});
      if(D&&dr){var autoU=dr.auto,isAuto=same(dr.apply,autoU);
        put(ws,r,7,isAuto&&y?{f:'IF('+A(r,5)+'>0,'+roundF('('+A(r,4)+'*'+A(wRow,3,true)+'+'+A(r,5)+'*'+A(wRow,5,true)+')','sisan')+','+A(r,4)+')',v:dr.apply}:dr.apply,{fmt:NF.won,b:true,note:isAuto?null:'평가사 결정단가'});}
      else put(ws,r,7,{f:A(r,4),v:x.apply},{fmt:NF.won,b:true});
      put(ws,r,8,{f:A(r,7)+'*'+A(r,3),v:(dr?dr.apply:x.apply)*x.size},{fmt:NF.won});r++;});
    put(ws,r,2,'토지감정평가액',{b:true,bg:TH.gray.bg});put(ws,r,3,{f:'SUM('+A(top,3)+':'+A(r-1,3)+')',v:gs.size},{fmt:NF.area,b:true,bg:TH.gray.bg});
    for(var c=4;c<=7;c++)put(ws,r,c,null,{bg:TH.gray.bg});
    put(ws,r,8,{f:'SUM('+A(top,8)+':'+A(r-1,8)+')',v:g.LAND_FINAL||0},{fmt:NF.won,b:true,bg:TH.gray.bg});
    landRef=A(r,8);r+=2;
    // 파트너 비교(토지)
    r=partnerTable(ws,r,'3. 파트너법인 비교 — 토지',typeof partnerLandRows==='function'?partnerLandRows():[],'기호');
  }
  if(!landOnly){
    r=title(ws,r,(bldOnly?'1':'4')+'. 건물 시산가액',TH.subj,'원가법 (2.건물평가 시트) · 기준시가는 참고');
    r=head(ws,r,2,['구분','면적(㎡)','금액(원)','원가법\n대비','비고'],TH.subj);
    put(ws,r,2,'원가법 (건물가액)',{b:true});put(ws,r,3,{f:ctx.bldSize,v:br.size||0},{fmt:NF.area});put(ws,r,4,{f:ctx.bldTotal,v:br.total||0},{fmt:NF.won,b:true});put(ws,r,5,'-');put(ws,r,6,'');bldRef=A(r,4);var rB=r;r++;
    var GJ=g.GJS_RESULT;
    if(GJ){put(ws,r,2,'기준시가 (상속·증여)',{c:SUB});put(ws,r,3,GJ.area||null,{fmt:NF.area,c:SUB});put(ws,r,4,GJ.total||0,{fmt:NF.won,c:SUB});
      put(ws,r,5,{f:'IF('+A(r,4)+'>0,'+A(rB,4)+'/'+A(r,4)+',"")',v:GJ.total?(br.total||0)/GJ.total:null},{fmt:'0.00"배"',c:SUB});put(ws,r,6,GJ.year+'년 고시 · 참고',{c:SUB,al:'l'});r++;
      put(ws,r,2,'기준시가 (양도)',{c:SUB});put(ws,r,3,GJ.area||null,{fmt:NF.area,c:SUB});put(ws,r,4,GJ.totalYD||0,{fmt:NF.won,c:SUB});
      put(ws,r,5,{f:'IF('+A(r,4)+'>0,'+A(rB,4)+'/'+A(r,4)+',"")',v:GJ.totalYD?(br.total||0)/GJ.totalYD:null},{fmt:'0.00"배"',c:SUB});put(ws,r,6,'조정률 없음 · 참고',{c:SUB,al:'l'});r++;}
    r++;
    r=partnerTable(ws,r,(bldOnly?'2':'5')+'. 파트너법인 비교 — 건물',typeof partnerBldRows==='function'?partnerBldRows():[],'층');
  }
  // 감정평가액
  r=title(ws,r,'감정평가액',TH.subj);
  r=head(ws,r,2,['구분','면적(㎡)','금액(원)','구성비'],TH.subj);
  var t0=r,parts=[];
  if(!bldOnly){put(ws,r,2,'토지',{b:true});put(ws,r,3,{f:ctx.gsSize,v:gs.size},{fmt:NF.area});put(ws,r,4,{f:landRef,v:g.LAND_FINAL||0},{fmt:NF.won});parts.push(r);r++;}
  if(!landOnly){put(ws,r,2,'건물',{b:true});put(ws,r,3,{f:ctx.bldSize,v:br.size||0},{fmt:NF.area});put(ws,r,4,{f:bldRef,v:br.total||0},{fmt:NF.won});parts.push(r);r++;}
  var total=(bldOnly?0:(g.LAND_FINAL||0))+(landOnly?0:(br.total||0));
  put(ws,r,2,'감정평가액',{b:true,bg:TH.gray.bg});put(ws,r,3,null,{bg:TH.gray.bg});
  put(ws,r,4,{f:'SUM('+A(t0,4)+':'+A(r-1,4)+')',v:total},{fmt:NF.won,b:true,bg:TH.gray.bg,sz:11});put(ws,r,5,null,{bg:TH.gray.bg});
  parts.forEach(function(pr){put(ws,pr,5,{f:'IF('+A(r,4,true)+'>0,'+A(pr,4)+'/'+A(r,4,true)+',"")',v:null},{fmt:'0.0%'});});
  ctx.final=X(SH.s3,r,4);r++;
  if(N(cgVal('ov_deskPrice'))){put(ws,r,2,'탁상가 대비',{c:SUB});put(ws,r,3,{f:ctx.desk,v:N(cgVal('ov_deskPrice'))},{fmt:NF.won,c:SUB});ws.mergeCells(r,3,r,3);
    put(ws,r,4,{f:'IF('+A(r,3)+'>0,'+A(r-1,4)+'/'+A(r,3)+'-1,"")',v:total/N(cgVal('ov_deskPrice'))-1},{fmt:'+0.00%;-0.00%;0.00%',c:SUB});put(ws,r,5,null);r++;}
  // 파트너 총액
  var P=g.PARTNER||{a:{},u:{}};
  var fins=typeof partnerFinRows==='function'?partnerFinRows():[];
  if(fins.length){r++;r=partnerTable(ws,r,'파트너법인 비교 — 총액',fins,'구분');}
}
// 파트너 비교 표 — 파트너 단가 칸(입력)만 채우면 금액·비율 수식이 따라온다. 총액 줄(mode amount)은 파트너 금액 직접
function partnerTable(ws,r,ttl,rows,keyHead){
  if(!rows.length)return r;
  var P=g.PARTNER||{u:{},a:{}},name=S(P.name)||'파트너';
  r=title(ws,r,ttl,TH.subj,'파트너 단가(또는 금액) 칸에 넣으면 금액·비율이 계산됩니다 · 서류엔 안 나감');
  r=head(ws,r,2,[keyHead,'면적(㎡)','온결 단가\n(원/㎡)','온결 금액(원)',name+' 단가\n(원/㎡)',name+' 금액(원)','단가 비율','금액 비율'],TH.subj);
  var top=r;
  rows.forEach(function(x){var k=String(x.key),am=x.mode==='amount',pu=am?0:N((P.u||{})[k]),pa=N((P.a||{})[k]);
    var lb=x.label+(x.sub?' '+x.sub:'');put(ws,r,2,lb.length>18?lb.slice(0,17)+'…':lb,{b:true,note:lb.length>18?lb:null});put(ws,r,3,x.size||null,{fmt:NF.area});
    put(ws,r,4,am?(x.unitText||null):(x.unit||null),{fmt:NF.won});put(ws,r,5,x.amount||null,{fmt:NF.won});
    put(ws,r,6,pu||null,{fmt:NF.won,bg:'FFFFFDF0'});
    var paF=pa>0?pa:{f:'IF('+A(r,6)+'>0,ROUND('+A(r,6)+'*'+A(r,3)+',0),"")',v:pu>0?Math.round(pu*x.size):null};
    put(ws,r,7,paF,{fmt:NF.won,bg:pa>0?'FFFFFDF0':null});
    put(ws,r,8,am?'-':{f:'IF(AND('+A(r,4)+'>0,N('+A(r,6)+')>0),'+A(r,4)+'/'+A(r,6)+',"")',v:null},{fmt:'0.0000'});
    put(ws,r,9,{f:'IF(AND(N('+A(r,5)+')>0,N('+A(r,7)+')>0),'+A(r,5)+'/'+A(r,7)+',"")',v:null},{fmt:'0.0000'});r++;});
  if(rows.length>1){put(ws,r,2,'합계',{b:true,bg:TH.gray.bg});put(ws,r,3,{f:'SUM('+A(top,3)+':'+A(r-1,3)+')'},{fmt:NF.area,b:true,bg:TH.gray.bg});put(ws,r,4,null,{bg:TH.gray.bg});
    put(ws,r,5,{f:'SUM('+A(top,5)+':'+A(r-1,5)+')'},{fmt:NF.won,b:true,bg:TH.gray.bg});put(ws,r,6,null,{bg:TH.gray.bg});
    put(ws,r,7,{f:'SUM('+A(top,7)+':'+A(r-1,7)+')'},{fmt:NF.won,b:true,bg:TH.gray.bg});put(ws,r,8,null,{bg:TH.gray.bg});
    put(ws,r,9,{f:'IF(N('+A(r,7)+')>0,SUMIF('+A(top,7)+':'+A(r-1,7)+',">0",'+A(top,5)+':'+A(r-1,5)+')/'+A(r,7)+',"")'},{fmt:'0.0000',b:true,bg:TH.gray.bg});r++;}
  return r+1;
}

// ═════════════════ 시트 4 — 청구서 ═════════════════
function sheet4(wb,ctx){
  var ws=wb.addWorksheet(SH.s4,{properties:{tabColor:{argb:'FF404040'}}});
  setup(ws,{1:2,2:20,3:16,4:16,5:16,6:12});
  var r=bigTitle(ws,1,'청구서',cgVal('ov_caseNo')+'  '+cgVal('ov_client'));
  var c=typeof cgFee==='function'?cgFee():null,src=typeof cgFeeSrc==='function'?cgFeeSrc():null;
  var basis=cgVal('cg_feeBasis')||'하한',mul=typeof cgFeeMul==='function'?cgFeeMul():1;
  var T=(g.ArapFee&&g.ArapFee.TABLE)||[];
  // 보수 구간표 — 맨 아래(본문은 25줄 안쪽). 평가수수료 수식이 이 표를 찾는다
  var tr0=29,tt=ws.getCell(tr0-1,2);tt.value='참고 — 감정평가 보수 구간표 (보수기준 별표 · 평가수수료 수식이 참조)';tt.font={name:FONT,size:10,bold:true,color:{argb:SUB}};
  head(ws,tr0,2,['초과 금액','하한 기본','기준 기본','상한 기본','요율(/10,000)'],TH.gray);
  var rowsT=T.slice().reverse().concat([]);rowsT.unshift([0,250000,250000,250000,0]);
  rowsT.forEach(function(t,k){var rr=tr0+1+k;t.forEach(function(v,q){put(ws,rr,2+q,v,{fmt:q<4?NF.won:null,c:SUB});});});
  var tA=tr0+1,tZ=tr0+rowsT.length,rng=function(col){return A(tA,col,true)+':'+A(tZ,col,true);};
  r=title(ws,r,'1. 감정평가수수료',TH.subj);
  put(ws,r,2,'의뢰인',{b:true,bg:TH.gray.bg});put(ws,r,3,cgVal('ov_client'),{al:'l'});ws.mergeCells(r,3,r,4);r++;
  put(ws,r,2,'감정평가액',{b:true,bg:TH.gray.bg});put(ws,r,3,{f:ctx.final,v:typeof cgAmount==='function'?cgAmount():0},{fmt:NF.won,b:true});ws.mergeCells(r,3,r,4);var vRow=r;r++;
  put(ws,r,2,'요율 기준',{b:true,bg:TH.gray.bg});put(ws,r,3,basis,{});ws.mergeCells(r,3,r,4);var bRow=r;r++;
  put(ws,r,2,'할증 배수',{b:true,bg:TH.gray.bg});put(ws,r,3,mul,{fmt:'0.0##',note:has(cgSurReason&&cgSurReason())?('할증 사유: '+cgSurReason()):null});ws.mergeCells(r,3,r,4);var mRow=r;r++;
  var V=A(vRow,3),k=basis==='기준'?4:basis==='상한'?5:3,kk=basis==='기준'?'1':basis==='상한'?'1.2':'0.8';
  var feeBase='ROUND(INDEX('+rng(k)+',MATCH('+V+'-0.5,'+rng(2)+',1))+('+V+'-INDEX('+rng(2)+',MATCH('+V+'-0.5,'+rng(2)+',1)))*INDEX('+rng(6)+',MATCH('+V+'-0.5,'+rng(2)+',1))/10000*'+kk+',0)';
  var M=A(mRow,3);
  var pasted=src&&src._src==='paste';
  put(ws,r,2,'요율 수수료',{b:true,bg:TH.gray.bg});
  var rawFee=src?(basis==='기준'?src.기준수수료:basis==='상한'?src.상한수수료:src.하한수수료):0;
  put(ws,r,3,pasted?rawFee:{f:feeBase,v:rawFee},{fmt:NF.won,note:pasted?'붙여넣은 수수료 계산서 값':null});ws.mergeCells(r,3,r,4);var fRow=r;r++;
  put(ws,r,2,'평가수수료',{b:true,bg:TH.gray.bg});
  put(ws,r,3,{f:'ROUNDDOWN(IF(AND('+M+'>1,'+A(fRow,3)+'*'+M+'<375000),375000,'+A(fRow,3)+'*'+M+'),-3)',v:c?c.평가수수료:null},{fmt:NF.won,b:true});ws.mergeCells(r,3,r,4);var feeRow=r;r+=2;
  r=title(ws,r,'2. 실비 및 청구금액',TH.subj);
  var items=[['여비','cg_travel',c&&c.여비],['물건조사비','cg_survey',c&&c.물건조사비],['공부발급비','cg_doc',c&&c.공부발급비],['기타실비','cg_etc',c&&c.기타실비],['특별용역비',null,c&&c.특별용역비]];
  var i0=r;
  items.forEach(function(it){put(ws,r,2,it[0],{b:true,bg:TH.gray.bg});put(ws,r,3,it[2]||0,{fmt:NF.won});ws.mergeCells(r,3,r,4);r++;});
  var rows=[['실비 소계','SUM('+A(i0,3)+':'+A(r-1,3)+')',c&&c.소계],
    ['합계 (천원 미만 절사)','ROUNDDOWN('+A(feeRow,3)+'+'+'{sub},-3)',c&&c.합계],
    ['부가가치세','ROUND({sum}*0.1,0)',c&&c.부가세],
    ['총계','{sum}+{vat}',c&&c.총계],
    ['기납부 착수금',null,c&&c.착수금],
    ['정산청구액','{tot}-{down}',c&&c.정산청구액]];
  var ref={};
  rows.forEach(function(it,q){var key=['sub','sum','vat','tot','down','due'][q];
    put(ws,r,2,it[0],{b:true,bg:key==='due'?TH.gray.bg:TH.gray.bg});
    var f=it[1]?it[1].replace(/\{(\w+)\}/g,function(_,k2){return ref[k2];}):null;
    put(ws,r,3,f?{f:f,v:it[2]}:(it[2]||0),{fmt:NF.won,b:key==='due'||key==='tot',sz:key==='due'?11:10});ws.mergeCells(r,3,r,4);
    ref[key]=A(r,3);r++;});
  r=note(ws,r+1,'평가수수료 = 보수 구간표로 계산(감정평가액 셀이 바뀌면 따라 바뀜) → 할증 배수 → 천원 미만 절사 · 합계 = (평가수수료 + 실비) 천원 미만 절사');
}

// ═════════════════ 시트 5 — 위치도 ═════════════════
function sheet5(wb,ctx,shots){
  var ws=wb.addWorksheet(SH.s5,{properties:{tabColor:{argb:'FF404040'}}});
  setup(ws,{1:2});
  var r=bigTitle(ws,1,'위치도',(typeof mapDocAddr==='function'?mapDocAddr():''));
  var list=[['광역위치도',shots.wide],['상세위치도',shots.detail],['위치도',shots.xlsx]].filter(function(x){return x[1]&&x[1].dataUrl;});
  if(!list.length){note(ws,r,'위치도 캡처가 없습니다'+(shots._err?' ('+shots._err+')':'')+' — 5. 위치도 탭에서 지도를 맞춘 뒤 엑셀을 다시 받으면 지금 배치 그대로 찍어 넣습니다.');return;}
  var colPx=12*7+5,x0=1;   // 열 너비 12 ≈ 89px
  list.forEach(function(it,k){
    var w=560,h=Math.round(w*it[1].h/it[1].w);
    var c0=1+k*7;   // 나란히(7열 간격 ≈ 620px)
    var cell=ws.getCell(r,c0+1);cell.value=it[0];cell.font={name:FONT,size:11,bold:true};
    var id=wb.addImage({base64:it[1].dataUrl,extension:'png'});
    ws.addImage(id,{tl:{col:c0,row:r},ext:{width:w,height:h},editAs:'oneCell'});});
}

// ═════════════════ 내려받기 ═════════════════
var BUSY=false;
async function download(btn){
  if(BUSY)return;BUSY=true;
  var st=document.getElementById('xlsx_status')||document.getElementById('doc_status');
  var msg=function(t,err){if(st){st.className='status'+(err?' err':'');st.textContent=t;}};
  if(btn)btn.disabled=true;
  try{
    // 화면 공유 창은 클릭 바로 뒤에만 뜰 수 있어서 위치도 캡처를 맨 먼저
    var noShot=!(typeof mapShotStore==='function'&&(function(s){return s.wide||s.detail||s.xlsx;})(mapShotStore()));
    if(noShot)msg('📸 위치도 — 크롬 창에서 「이 탭」을 고르고 [공유]를 누르세요 (취소하면 위치도 없이 받습니다)');
    var shots=await mapShots();
    msg('⏳ 엑셀 만드는 중… (시점수정 산출내역 정리)');
    if(!g.ExcelJS)await loadScript('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js');
    try{calcGongsi();}catch(e){console.warn(e);}
    try{renderBldCalc();}catch(e){console.warn(e);}
    var wb=new g.ExcelJS.Workbook();wb.creator='온결 토지건물';wb.created=new Date();
    wb.calcProperties={fullCalcOnLoad:true};
    var ctx={};
    await sheet1(wb,ctx);
    sheet2(wb,ctx);
    sheet3(wb,ctx);
    sheet4(wb,ctx);
    sheet5(wb,ctx,shots);
    var buf=await wb.xlsx.writeBuffer();
    var name=(cgVal('ov_caseNo')||'토지건물')+'_'+(cgVal('ov_client')||'의뢰인')+'_산출내역.xlsx';
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},4000);
    msg('✅ 엑셀을 받았습니다 — '+name+((shots.wide||shots.detail||shots.xlsx)?'':' (위치도 없음'+(shots._err?': '+shots._err:'')+')'));
    return buf;
  }catch(e){console.error('엑셀 내보내기',e);msg('⚠ 엑셀 만들기 실패: '+(e&&e.message||e),true);throw e;}
  finally{BUSY=false;if(btn)btn.disabled=false;}
}
g.ArapTojiXlsx={download:download,_roundF:roundF,_timeDetail:timeDetail};
})(window);
