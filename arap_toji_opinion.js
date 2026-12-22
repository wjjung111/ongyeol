/* Codex: 토지건물 의견서 자동완성. 원본 hwpx는 보존하고 출력할 때만 반복표를 확장한다. */
(function(){
'use strict';
var HP='http://www.hancom.co.kr/hwpml/2011/paragraph';
var tokenRE=/\{\{([^{}]+)\}\}/g;
var text=function(v){return v==null?'':String(v);};
var money=function(v){return v==null?'':won(v);};
var fixed=function(v,n){return v==null?'':Number(v).toFixed(n);};
var area=function(v){return v==null?'':docArea(num(v));};
// 숫자칸에 '-'처럼 숫자가 없는 글자를 직접 적어 넣었으면 0으로 바꾸지 않고 화면에 보이는 그대로 내보낸다.
var mark=function(v){var s=text(v).trim();return s&&!/[0-9]/.test(s)?s:null;};
var val=function(id){return cgVal(id);};
function address(s){
  var m=text(s).trim().match(/^(.*?)\s+(산\s*\d+(?:-\d+)?|\d+(?:-\d+)?)(?:번지)?$/);
  return m?{loc:m[1],lot:m[2]}:{loc:text(s),lot:''};
}
// 개요 산문 "본건은 ○○시 ○○구 ○○동 소재 …" — 지번·'토지 및 건물'·'외 N필지'는 빼고 시·구·동(읍·면)까지.
// 토지 조회로 받은 전체 주소가 있으면 그것(「서울특별시 송파구 삼전동」 — 2026-10-13 사용자 요청), 없으면 소재지 칸(동).
function dongAddr(){
  var L0=LANDS[0]||{};
  if(typeof landLoc==='function'&&text(landLoc(L0)).trim())return text(landLoc(L0)).trim();
  var s=text(L0['소재지']).trim()||text(L0.fullAddr).trim()||
    text(cheongguAddr()).replace(/\s*외\s*\d+\s*필지/,'').replace(/\s*토지(\s*및\s*건물)?\s*$/,'');
  return address(s).loc;
}
// 「2) 거래사례의 선정 및 그 이유」 앞부분 — 도시지역은 기준시점부터 3년, 도시지역 밖(관리·농림·자연환경보전)은 5년 이내 사례(2026-12-02 사용자 요청).
// 본건 필지 용도지역으로 정한다. 비었거나 모르면 종전처럼 도시지역 3년.
function tradeScopeText(zones,tradeDate,baseDate){
  if(!zones){var ps=typeof landParcels==='function'?landParcels():(typeof LANDS!=='undefined'?LANDS:[]);zones=ps.map(function(L){return String((L&&L['용도지역'])||'');});}
  var z=zones.join(' '),urban=/주거|상업|공업|녹지/.test(z),k=[];
  if(/관리/.test(z))k.push('관리지역');if(/농림/.test(z))k.push('농림지역');if(/자연환경/.test(z))k.push('자연환경보전지역');
  // 선정한 거래사례가 그 기간을 넘겼으면(실무기준 [610-1.5.3.1] 특별한 사유) 「… N년 이내의 적정한 거래사례가 없어 N년을 초과한」(2026-12-06 사용자 요청).
  function dn(s){var m=String(s==null?'':s).match(/(\d{4})\s*[.\-\/]?\s*(\d{1,2})\s*[.\-\/]?\s*(\d{1,2})/);return m?(+m[1])*10000+(+m[2])*100+(+m[3]):null;}
  function scope(head,n){var t=dn(tradeDate),b=dn(baseDate),s=head+' 기준시점으로부터 '+n+'년 이내의';
    return t!=null&&b!=null&&t<b-n*10000?s+' 적정한 거래사례가 없어 '+n+'년을 초과한':s;}
  if(!k.length)return scope('도시지역 내 토지로서',3);
  var name=urban?'도시지역 외 토지를 포함하는 토지로서':k.length===1?k[0]+' 내 토지로서':'도시지역 외 토지로서';
  return scope(name,5);
}
// 화면 미리 보기(토지건물.html gaReasonNote) — 의견서 양식 「2) 거래사례의 선정 및 그 이유」 문장 그대로. 채택 사례가 없으면 null.
function tradeReasonText(){
  if(typeof TRADES==='undefined'||typeof GA==='undefined'||!TRADES[GA.idx])return null;
  var scope=tradeScopeText(null,TRADES[GA.idx].date,val('base_gijun')),m=scope.match(/(\d)년을 초과한$/);
  return {over:!!m,years:m?+m[1]:0,text:'본건은 '+scope+' 거래사례 중 본건의 용도지역, 이용상황, 지리적 접근성, 가치형성요인의 유사성 등을 고려하여 본건과 비교하기에 적정하다고 판단되는 거래사례#'+tNo(GA.idx)+'을 선정하였음.'};
}
window.tradeReasonText=tradeReasonText;
function factors(prefix,values){
  var m={};['가로','접근','환경','획지','행정','기타'].forEach(function(k,i){m[prefix+'_'+k]=fixed(num(values[i]),2);});return m;
}
function landMap(L,i){
  var m={'토지_번호':i+1,'필지_번호':i+1,'공시개별_번호':i+1};
  ['소재지','지번','지목','용도지역','이용상황','형상','지세','비고'].forEach(function(k){m['토지_'+k]=text(L[k]);});
  if(!m['토지_비고'].trim())m['토지_비고']='-';   // 비고는 비워두지 않고 '-'
  m['토지_면적']=mark(L['면적'])||area(L['면적']);
  m['토지_공시지가']=mark(L['공시지가'])||(hasV(L['공시지가'])?money(num(L['공시지가'])):'');
  // V-World의 도로교통은 하나의 코드명. 임의로 두 의미로 쪼개지 않는다(템플릿 도로교통 칸도 {{토지_도로}} 한 줄).
  m['토지_도로']=text(L['도로교통']);return m;
}
function standardMap(S,i){
  var m={'표준지_기호':String.fromCharCode(65+i)};
  ['소재지','지번','지목','용도지역','형상','이용상황','도로교통','지세'].forEach(function(k){m['표준지_'+k]=text(S[k]);});
  m['표준지_면적']=mark(S['면적'])||area(S['면적']);
  m['표준지_공시지가']=mark(S['공시지가'])||money(num(S['공시지가']));return m;
}
// 사정면적 칸 — 평가에 쓴 면적(사정면적)만 적는다.
// 양식에 공부면적 칸이 따로 있으므로 「223.7 x 1/2 = 111.85」 같은 산식은 쓰지 않는다(2026-09-18 양식 개정).
function evalArea(L,row){
  var size=num(row&&row.size)||landArea(L);
  return size?area(size):(mark(L['면적'])||area(L['면적']));
}
// 용도지역별 구역의 서류 번호 칸 — 좁은 일련번호 칸이라 줄임말(일반상업·3종일주)
function zoneDocNo(k){var lb=typeof zoneLabel==='function'?zoneLabel(k):'';if(lb)return lb;   // 구분 이름(도로저촉 부분 등)이 있으면 그대로
  var n=zoneName(k);return typeof shortY==='function'?shortY(n):n;}
// 평가 줄 찾기 — docRows의 key(필지 번호 또는 구역 'z0'), key가 없던 옛 결과면 같은 자리
function rowOfKey(rows,k){rows=rows||[];var r=rows.find(function(x){return x.key===k;});return r||(typeof k==='number'?rows[k]:null);}
// 서류 번호 칸에 쓸 평가 줄 이름 — 구역은 줄임말(일반상업), 묶음 필지는 「일단지」, 그 밖은 필지 번호
function docNoOf(k){
  if(typeof isZoneKey==='function'&&isZoneKey(k))return zoneDocNo(+k.slice(1));
  if(typeof isGrpRow==='function'&&isGrpRow(k))return typeof groupWord==='function'?groupWord():'일단지';
  return String(typeof landParcelNo==='function'?landParcelNo(k):k+1);}
function parcelMap(L,i,gs,ga){
  var g=rowOfKey(gs.rows,i)||{},a=rowOfKey(ga.rows,i)||{};
  return Object.assign({_daegu:typeof stdDaegu==='function'?stdDaegu(g.stdIdx):''},landMap(L,i),standardMap(STDS[g.stdIdx]||{},g.stdIdx),factors('공시개별',g.factors),factors('거래개별',a.factors||[]),{
    '토지_사정면적':evalArea(L,g),
    '공시개별_의견':typeof landGop==='function'?text(landGop(L)):val('g_opinion'),   // 필지별 비교의견(개별요인 표의 필지마다 의견 행)
    '거래개별_의견':typeof landGaop==='function'?text(landGaop(L)):val('ga_opinion'),   // 거래사례비교법 개별요인 표도 필지마다 의견 행
    '공시시점_치':fixed(g.time,5),'공시_지역요인':fixed(g.area,3),'공시개별_계':fixed(g.individual,3),
    '그밖_결정보정치':fixed(g.etc,2),'공시_산정단가':money(g.calculated),'공시_적용단가':money(g.apply),'공시_시산가액':money(g.total),
    '거래_채택단가':money(a.source),'거래_사정':fixed(a.sajeong,3),'거래_시점':fixed(a.time,5),'거래_지역':fixed(a.area,3),
    '거래_개별계':fixed(a.individual,3),'거래_산정단가':money(a.calculated),'거래_결정단가':money(a.apply),'거래_시산가액':money(a.total)
  });
}
function tradeMap(c,n){
  c=c||{};var m={},cal=tradeCalc(c),prefix='거래'+n+'_';
  var fields={소재지:'loc',용도지역:'use',지목:'jimok',승인일:'appr',주구조:'struct',내용연수:'life',거래일:'date'};
  Object.keys(fields).forEach(function(k){m[prefix+k]=text(c[fields[k]]);});
  ['토지면적','건물면적'].forEach(function(k,i){var v=c[i?'bldA':'landA'];m[prefix+k]=mark(v)||(hasV(v)?area(v):'');});
  m[prefix+'재조달']=mark(c.reCost)||(hasV(c.reCost)?money(num(c.reCost)):'');
  m[prefix+'총액']=mark(c.total)||(hasV(c.total)?money(num(c.total)):'');
  var active=['loc','total','landA','landUnit'].some(function(k){return hasV(c[k]);});
  // 자동계산 칸은 화면과 같은 규칙 — 계산할 재료가 없거나 결과가 0이면 0이 아니라 '-'로 적는다.
  m[prefix+'잔존연수']=active?((manualNum(c.rest)||cal.restAuto!=null)?text(cal.rest):'-'):'';
  var keys={건물단가:'bldUnit',건물금액:'bldAmt',토지금액:'landAmt',토지단가:'landUnit'};
  Object.keys(keys).forEach(function(k){m[prefix+k]=active?(cal[keys[k]]?money(cal[keys[k]]):'-'):'';});
  // 토지만 — 거래사례 표의 건물 칸(8줄)은 남기고, 토지만의 거래라 비어 있는 칸은 '-'(토지만 정답 샘플과 같게)
  var bk=['건물면적','승인일','주구조','재조달','내용연수','잔존연수','건물단가','건물금액'];
  // 사례마다 「토지만 거래」를 체크했으면 건물 칸은 값이 있어도(내용연수 기본 40 등) 모두 '-'(2026-12-02 사용자 요청)
  if(active&&c.landOnly)bk.forEach(function(k){m[prefix+k]='-';});
  else if(active&&typeof LAND_ONLY!=='undefined'&&LAND_ONLY)bk.forEach(function(k){
    if(!String(m[prefix+k]||'').trim())m[prefix+k]='-';});
  m[prefix+'비고']=text(c.note).trim();
  return m;
}
// 거래사례 표 맨 아래에 '비 고' 행을 붙인다(화면 비고 칸 → 문서, 2026-10-29 요청). 양식에는 비고 행이 없으므로
// 바로 위 일반 행(토지금액)을 복제해 글자모양을 빌리고, 표 아래 굵은 테두리는 새 맨 아래 행으로 옮긴다.
function addTradeNoteRow(tbl){
  var rows=children(tbl,'tr'),last=rows[rows.length-1],prev=rows[rows.length-2];
  var row=prev.cloneNode(true),lastCells=children(last,'tc'),prevCells=children(prev,'tc');
  children(row,'tc').forEach(function(tc,i){
    var col=Number(children(tc,'cellAddr')[0].getAttribute('colAddr')),ts=descendants(tc,'t');
    if(ts.length){ts[0].textContent=col?'{{거래'+col+'_비고}}':'비 고';ts.slice(1).forEach(function(t){t.textContent='';});}
    children(tc,'cellAddr')[0].setAttribute('rowAddr',String(rows.length));
    if(lastCells[i])tc.setAttribute('borderFillIDRef',lastCells[i].getAttribute('borderFillIDRef'));
  });
  lastCells.forEach(function(tc,i){if(prevCells[i])tc.setAttribute('borderFillIDRef',prevCells[i].getAttribute('borderFillIDRef'));});
  clearLines(row);tbl.appendChild(row);
  tbl.setAttribute('rowCnt',String(rows.length+1));
  var h=Math.max.apply(null,children(row,'tc').map(function(c){return Number(children(c,'cellSz')[0].getAttribute('height'));}));
  var sz=children(tbl,'sz')[0];if(sz)sz.setAttribute('height',String(Number(sz.getAttribute('height'))+h));
}
// 토건 양식은 거래사례 표의 사례 한 열 전체가 굵은 글씨(옛 '채택 사례' 표시 — 첫 표는 #1, 둘째 표는 #2)라
// 문서에서 그 열(이어지는 표는 #4…)까지 굵게 나왔다. 굵게는 토지단가 행만 남긴다(2026-11-19 요청) —
// 머리 행·토지단가 행을 뺀 행마다 사례 칸 글자모양을 그 행에서 가장 많이 쓴 것(보통 글씨)으로 맞춘다.
function plainTradeCols(tbl){
  children(tbl,'tr').forEach(function(tr,ri){
    if(!ri||tr.textContent.indexOf('_토지단가}}')>=0)return;
    var runs=[],cnt={},best=null;
    children(tr,'tc').slice(1).forEach(function(tc){descendants(tc,'run').forEach(function(r){runs.push(r);});});
    runs.forEach(function(r){var id=r.getAttribute('charPrIDRef');cnt[id]=(cnt[id]||0)+1;if(best==null||cnt[id]>cnt[best])best=id;});
    if(best!=null)runs.forEach(function(r){r.setAttribute('charPrIDRef',best);});
  });
}
// 거래사례 표 맨 오른쪽 열은 오른쪽 선이 없는 테두리(양식: 안쪽 칸 9 ↔ 끝 칸 13 등)인데, 양식의 용도지역·지목 행은
// 끝 칸도 안쪽 테두리(오른쪽 선 있음)라 문서에서 #3·#6 칸 오른쪽에 선이 튀어나왔다(2026-12-01 요청).
// 표마다 '안쪽 칸 테두리 → 끝 칸 테두리' 짝을 행 다수결로 읽어 두었다가(열 늘리기·지우기 전),
// 마지막에 행마다 끝 칸은 끝 테두리로, 나머지 사례 칸은 안쪽 테두리로 맞춘다(4열로 늘린 표·2건만 남은 표도 같이 바로잡힘).
function tradeEdgeMap(tbl){
  var votes={};
  children(tbl,'tr').forEach(function(tr){
    var cells=children(tr,'tc');if(cells.length<3)return;
    var inner=cells[cells.length-2].getAttribute('borderFillIDRef'),edge=cells[cells.length-1].getAttribute('borderFillIDRef');
    if(inner===edge)return;
    var v=votes[inner]=votes[inner]||{};v[edge]=(v[edge]||0)+1;
  });
  var toEdge={},toInner={};
  Object.keys(votes).forEach(function(inner){
    var best=null;Object.keys(votes[inner]).forEach(function(e){if(best==null||votes[inner][e]>votes[inner][best])best=e;});
    toEdge[inner]=best;toInner[best]=inner;
  });
  return {toEdge:toEdge,toInner:toInner};
}
function fixTradeEdges(tbl,m){
  children(tbl,'tr').forEach(function(tr){
    var cells=children(tr,'tc');
    cells.forEach(function(tc,i){
      if(!i)return;                                  // 항목 이름 칸은 그대로
      var bf=tc.getAttribute('borderFillIDRef'),want=i===cells.length-1?m.toEdge[bf]:m.toInner[bf];
      if(want)tc.setAttribute('borderFillIDRef',want);
    });
  });
}
// 거래시점에 이미 내용연수를 넘긴 사례(경과연수 ≥ 내용연수) — 잔존연수를 관찰감가로 직접 정하게 되는 경우.
// 의견서 거래사례 표에서 그 사례의 건물 감가 관련 칸을 빨간 글씨로 내보내 눈에 띄게 한다.
function overAged(c){
  if(!c)return false;
  var life=num(c.life),cal=tradeCalc(c);
  return life>0&&cal.elapsed!=null&&cal.elapsed>=life;
}
var AGED_FIELDS=['승인일','주구조','재조달','내용연수','잔존연수'];
function markAgedCol(table,n){
  var cells=descendants(table,'tc');
  AGED_FIELDS.forEach(function(k){
    var tok='{{거래'+n+'_'+k+'}}';
    cells.forEach(function(tc){
      if(tc.textContent.indexOf(tok)<0)return;
      descendants(tc,'run').forEach(function(run){if(descendants(run,'t').length)markRun(run,'r');});
    });
  });
}
// 거래사례 표 아래 한 줄 메모 문단 — 양식의 '[출처 : …]' 줄을 복제해 글자모양을 빌리고,
// 문단모양은 본문 줄(왼쪽부터 시작하는 산문)에서 가져온다.
function bldNoteText(){var s=window.BLD_STATE;return text(s&&s._note).trim();}
// 건물 「2) 보정단가」 문단(부대설비 보정단가 문장) 아래에 화면에서 적은 보완 문구를 줄마다 한 문단으로 붙인다.
// 그 문단을 복제해 글자 모양·문단 모양을 그대로 쓴다. 문단을 못 찾으면(양식이 바뀜) 아무것도 하지 않는다.
// 증축 문구(2026-12-09 사용자 문안) — 증축 표시 줄·증축분 줄이 있으면 산출개요 감가수정 문장 뒤에 한 문단
// 「본건 건물 중 2층(163.8㎡)는 증축(2001.12.21) 되었으며 증축 내용연수 보정등을 고려하여 감정평가 하였음.」
function bldExtText(rows){
  rows=rows||[];var ex=rows.filter(function(r){return (r.ext||r.split)&&!r.out;});if(!ex.length)return '';
  var dongs={};rows.forEach(function(r){dongs[text(r.data['동'])]=1;});var multi=Object.keys(dongs).length>1;
  var items=ex.map(function(r){var d=r.data,dn=text(d['동']).trim();
    var fl=text(d['층별']).trim();return (multi&&dn&&fl.indexOf(dn)!==0?dn+(/동$/.test(dn)?'':'동')+' ':'')+fl+'('+area(r.size)+'㎡)';});
  var dates=[];ex.forEach(function(r){var s=docDot(text(r.data['사용승인일']));if(s&&dates.indexOf(s)<0)dates.push(s);});
  return '본건 건물 중 '+items.join(', ')+'는 증축'+(dates.length?'('+dates.join(', ')+')':'')+' 되었으며 증축 내용연수 보정등을 고려하여 감정평가 하였음.';
}
// 건물만 평가 — 용도에 「연면적제외」라고 적힌 층(옥탑 계단실, 물탱크실 등)이 공부면적 합계에 들어 있으면 개요 표 아래에 밝힌다(2026-12-23)
function bldExclText(rows){
  rows=(rows||[]).filter(function(r){return !r.out;});
  if(rows.some(function(r){return r.split||r.splitBase;}))return '';
  var g=function(r){return r.gongbu!=null?r.gongbu:r.size;},sum=function(a){return a.reduce(function(s,r){return s+g(r);},0);};
  var ex=rows.filter(function(r){return /연면적\s*제외/.test(text(r.data['용도']));});
  if(!ex.length||ex.length===rows.length)return '';
  return ' ※ 상기 면적은 공부상 연면적 '+area(sum(rows)-sum(ex))+'㎡에 연면적에서 제외된 '+ex.map(function(r){return text(r.data['층별'])+' '+area(g(r))+'㎡';}).join(', ')+'를 포함한 면적임.';
}
function insertAreaNote(doc,note){
  if(!note)return;
  var at=children(doc.documentElement,'p').find(function(p){return p.textContent.trim().indexOf('※ 평가대상 건물의 구조')===0;});if(!at)return;
  var p=at.cloneNode(true),ts=descendants(p,'t');if(!ts.length)return;
  ts.forEach(function(t,i){t.textContent=i?'':note;});p.setAttribute('pageBreak','0');p.setAttribute('columnBreak','0');
  clearLines(p);at.parentNode.insertBefore(p,at.nextSibling);
}
function insertExtNote(doc,note){
  if(!note)return;
  var ps=children(doc.documentElement,'p').filter(function(p){return !descendants(p,'tbl').length;});
  var at=ps.find(function(p){return p.textContent.indexOf('관찰감가법을 병용')>=0;})||ps.find(function(p){return p.textContent.indexOf('정액법을 기준')>=0;});
  if(!at)return;
  var p=at.cloneNode(true);
  children(p,'run').slice(1).forEach(function(r){r.remove();});
  var run=children(p,'run')[0];if(!run)return;
  var ts=descendants(run,'t');
  if(ts.length)ts.forEach(function(t,i){t.textContent=i?'':note;});
  else{var t=doc.createElementNS(HP,'hp:t');t.textContent=note;run.appendChild(t);}
  p.setAttribute('pageBreak','0');p.setAttribute('columnBreak','0');
  clearLines(p);at.parentNode.insertBefore(p,at.nextSibling);
}
function insertBldNote(doc,note){
  if(!note)return;
  var at=children(doc.documentElement,'p').find(function(p){return !descendants(p,'tbl').length&&p.textContent.indexOf('부대설비 보정단가')>=0;});
  if(!at)return;
  var src=at;
  note.split(/\r?\n/).forEach(function(line){
    line=line.trim();if(!line)return;
    var p=src.cloneNode(true);
    children(p,'run').slice(1).forEach(function(r){r.remove();});
    var run=children(p,'run')[0];if(!run)return;
    var ts=descendants(run,'t');
    if(ts.length)ts.forEach(function(t,i){t.textContent=i?'':line;});
    else{var t=doc.createElementNS(HP,'hp:t');t.textContent=line;run.appendChild(t);}
    p.setAttribute('pageBreak','0');p.setAttribute('columnBreak','0');
    clearLines(p);at.parentNode.insertBefore(p,at.nextSibling);at=p;
  });
}
function makeNoteP(doc,note){
  var ps=children(doc.documentElement,'p');
  var src=ps.find(function(p){return p.textContent.indexOf('[출처 :')>=0;});
  var body=ps.find(function(p){return /^본건은\s/.test(p.textContent.trim());});
  if(!src&&!body)return null;
  var p=(src||body).cloneNode(true);
  children(p,'run').slice(1).forEach(function(r){r.remove();});
  var run=children(p,'run')[0];if(!run)return null;
  var ts=descendants(run,'t');
  if(ts.length)ts.forEach(function(t,i){t.textContent=i?'':note;});
  else{var t=doc.createElementNS(HP,'hp:t');t.textContent=note;run.appendChild(t);}
  if(body)p.setAttribute('paraPrIDRef',body.getAttribute('paraPrIDRef'));
  p.setAttribute('pageBreak','0');p.setAttribute('columnBreak','0');
  clearLines(p);return p;
}
// 평가사례 소재지 칸은 늘 '동명' 줄 + '본번-부번' 줄 두 줄로 나눈다.
// 지번 표기가 제각각이어도(붙여쓰기 '자양동634-19', 전각 숫자, 여러 모양의 붙임표, '번지', '산')
// 뒷부분이 반드시 아랫줄로 가도록 address()보다 넓게 잡고, 그래도 못 찾으면 마지막 낱말을 내린다.
function splitJibun(s){
  // 먼저 '본번 - 부번'의 붙임표 앞뒤 공백을 없애고 모양이 다른 붙임표도 ASCII '-'로 맞춘다.
  // (KAPA HUB에서 붙여넣은 값이 '자양동 634- 19'처럼 오면 '634-'에서 잘려 두 줄이 어긋났다)
  var t=text(s).replace(/\s+/g,' ').trim()
    .replace(/([0-9０-９])\s*[-‐‑‒–—―−ー－~]\s*([0-9０-９])/g,'$1-$2');
  var m=t.match(/^(.*?)\s*((?:산\s*)?[0-9０-９]+(?:-[0-9０-９]+)?\s*(?:번지)?)$/);
  if(m)return {loc:m[1].trim(),lot:m[2].replace(/\s+/g,'')};
  var i=t.lastIndexOf(' ');
  return i>0?{loc:t.slice(0,i),lot:t.slice(i+1)}:{loc:t,lot:''};
}
// 금액 칸에 숫자 뒤로 '(평균단가)' 같은 메모를 같이 적어 두면, 숫자는 천단위 콤마로 다시 쓰고
// 뒤에 적은 글자는 한글 문서에도 적은 그대로 내보낸다(2026-09-22 요청).
// 숫자로 시작하지 않으면('-' 등) 손댄 적 없는 그대로.
function moneyNote(v){
  var s=text(v).trim();if(!s)return '';
  var m=s.match(/^-?[0-9][0-9,\s]*(?:\.[0-9]+)?/);
  if(!m)return s;
  var head=m[0].replace(/\s+$/,''),n=num(head);if(!n)return s;
  var rest=s.slice(head.length);
  return money(n)+(rest.trim()?(/^\s/.test(rest)?' ':'')+rest.trim():'');
}
function appraisalMap(a){
  var ad=splitJibun(a.loc);return {'평사1_기호':text(a.no),'평사1_소재지':ad.loc,'평사1_지번':ad.lot,
    '평사1_지목':text(a.jimok),'평사1_용도지역':text(a.use),'평사1_이용상황':text(a.cond),
    '평사1_단가':moneyNote(a.unit),'평사1_목적':text(a.purp),'평사1_시점':docDot(a.base)};
}
function floorMap(r){
  // 면적 두 가지 — 재조달원가 표는 공부(연)면적, 건물가액 산출 표는 평가에 쓴 사정면적
  // 증축분으로 나눈 층(2026-12-09)은 줄마다 제 몫 면적, 해당층 끝에 「(증축)」
  var d=r.data;return {'층1_번호':text(d['동'])||'가','층1_해당층':text(d['층별'])+(r.split||r.ext?'(증축)':''),'층1_면적':area(r.size),
    '층1_공부면적':area(r.split||r.splitBase?r.size:(r.gongbu!=null?r.gongbu:r.size)),
    // 구조는 한 줄만 쓴다 — 빈 둘째 줄({{층N_구조2}})은 지우는 손이 가서 템플릿에서 뺐다.
    '층1_이용상황':text(d['용도']),'층1_구조':text(d['구조']),'층1_재조달':money(r.reCost),
    // 관찰감가면 잔가율은 유효경과연수 기준(r.remaining이 이미 그 값) — 실제 경과연수 칸은 사용승인일 기준 그대로
    '층1_내용연수':text(r.life),'층1_경과연수':text(r.elapsed),'층1_유효경과연수':text(r.eff!=null?r.eff:r.elapsed),'층1_잔가율':r.remaining+'/'+r.life,
    '층1_적용단가':money(r.apply),'층1_금액':money(r.total)};
}
// 일부만 평가하는 건물(평가외 층이 섞였거나 사정면적 < 공부면적인 층이 있음) — 개요 표를 층마다 한 줄로 펼친다.
// 일련번호·소재지·사용승인일은 그 동의 줄들에 걸쳐 세로로 합치고(bldRuns), 비고는 평가하는 층 「평가대상」(굵게) / 평가외 층 「감정평가 외」.
// (2026-12-02 사용자 요청, 안성 보동리 기숙사 — 「일부 감정평가 외(197.46㎡)」만으론 어느 층을 평가했는지 안 보였음)
function bldPartial(g){
  var out=g.rows.filter(function(r){return r.out;}).length;
  if(out===g.rows.length)return false;   // 동 전체가 평가외면 한 줄 「감정평가 외」 그대로
  // 증축분으로 나눈 층은 나눈 사정면적 합(splitSum)과 공부면적을 비교(2026-12-09)
  return out>0||g.rows.some(function(r){var s=r.splitBase?r.splitSum:r.size,tol=r.splitBase?0.1:0.005;return r.gongbu!=null&&r.gongbu>0&&s<r.gongbu-tol;});
}
function floorRowMap(base,r){
  var d=r.data,m=Object.assign({},base);
  m['건물_구조']=text(d['구조'])||base['건물_구조'];m['건물_층수']=text(d['층별']);m['건물_용도']=text(d['용도'])||base['건물_용도'];
  m['건물_면적']=r.split?'-':area(r.gongbu!=null?r.gongbu:r.size);m['건물_사정면적']=r.out?'-':area(r.size);
  m['건물_비고']=r.out?'감정평가 외':'평가대상';m._target=!r.out;return m;
}
function buildingMaps(rows){
  var groups=[];
  rows.forEach(function(r){var key=text(r.data['동'])||'가',g=groups.find(function(x){return x.key===key;});
    if(!g){g={key:key,rows:[]};groups.push(g);}g.rows.push(r);});
  var maps=[],runs=[],partial=false,jbs={};
  groups.forEach(function(g){var j=text(g.rows[0].data['지번']).trim();if(j)jbs[j]=1;});var perJb=Object.keys(jbs).length>1;
  groups.forEach(function(g){var base=groupMap(g);
    if(!bldPartial(g)){maps.push(base);return;}
    partial=true;runs.push([maps.length,g.rows.length]);
    g.rows.forEach(function(r){maps.push(floorRowMap(base,r));});});
  maps._runs=partial?runs:null;
  if(partial){var sum=function(f){return rows.reduce(function(s,r){return s+f(r);},0);};
    maps._sum={gongbu:area(sum(function(r){return r.gongbu!=null?r.gongbu:r.size;})),size:area(sum(function(r){return r.out?0:r.size;}))};}
  return maps;
  function groupMap(g){
    var unique=function(k){return Array.from(new Set(g.rows.map(function(r){return text(r.data[k]);}).filter(Boolean))).join(', ');};
    // 건물 소재지·지번은 토지 표와 같은 표기(동명 + 지번). 층별 행에 값이 있으면 그것을, 없으면 첫 필지 토지 값을 쓴다.
    // 필지별 건물(2026-12-09): 층 줄 지번 칸의 필지 소재지, 동별 대장 주용도·도로명 — 없으면 첫 필지·위 칸(예전대로)
    var first=(g.rows[0]&&g.rows[0].data)||{},jb0=text(first['지번']).trim();
    var land=(jb0&&LANDS.find(function(l){return text(l['지번']).trim()===jb0;}))||LANDS[0]||{};
    // 건물만 평가(2026-12-23) — 한 동이고 층 줄 지번이 비었거나 대표 지번뿐이면 건물이 걸친 필지를 모두 적고(883-12, 883-13, 넷부터 「외 n필지」), 대장 층수 「4/0」은 「지상 4층」으로
    var jbAll=jb0,flr=text(val('bt_flrs')).trim();
    if(bldOnly()){
      if(groups.length===1&&LANDS.length&&g.rows.every(function(r){var j=text(r.data['지번']).trim();return !j||j===text(LANDS[0]['지번']).trim();})){var js=[];LANDS.forEach(function(l){var j=text(l['지번']).trim();if(j&&text(l['소재지'])===text(land['소재지'])&&js.indexOf(j)<0)js.push(j);});
        jbAll=js.length>3?js[0]+' 외 '+(js.length-1)+'필지':js.join(', ');}
      if(/^\d+\s*\/\s*\d+$/.test(flr)&&typeof floorsText==='function')flr=floorsText(false,flr)||flr;
    }
    return {'건물_번호':g.key,'건물_소재지':text(first['소재지'])||text(land['소재지']),'건물_지번':jbAll||text(land['지번']),
      '건물_구조':unique('구조')||val('bt_strct'),'건물_층수':groups.length===1?flr:unique('층별'),
      // 대상물건 개요의 건물 용도는 건축물대장 주용도 한 줄만(층별 용도를 다 붙이면 표가 너무 길어짐 — 상세는 요항표·명세표에)
      '건물_용도':(perJb&&text(first['주용도']).trim())||val('bt_purps')||unique('용도'),
      // 물건 표는 공부(연)면적과 사정면적을 나란히 적는다
      '건물_면적':area(g.rows.reduce(function(s,r){return s+(r.gongbu!=null?r.gongbu:r.size);},0)),
      '건물_사정면적':area(g.rows.reduce(function(s,r){return s+r.size;},0)),
      // 비고는 비워두지 않고 '-' — 평가외 층이 있으면 「일부 감정평가 외(면적)」(2026-12-01, 토지 나눈 필지 비고와 같은 말)
      // 사용승인일은 그 동 층 줄에 적힌 날짜(동별 사용승인일), 없으면 위 「사용승인일」 칸 (2026-12-08 증축 동)
      '건물_승인일':(function(){var ds=Array.from(new Set(g.rows.map(function(r){return text(r.data['사용승인일']).trim();}).filter(Boolean)));
        var blank=g.rows.some(function(r){return !text(r.data['사용승인일']).trim();}),top=text(val('bt_useApr')).trim();
        if(blank&&top&&ds.indexOf(top)<0)ds.unshift(top);
        return ds.length?ds.map(docDot).join(', '):docDot(top);})(),'건물_비고':(function(){var o=g.rows.filter(function(r){return r.out;});if(!o.length)return '-';
        var a=o.reduce(function(s,r){return s+(r.outSize||0);},0);return (o.length===g.rows.length?'감정평가 외':'일부 감정평가 외')+(a&&o.length<g.rows.length?'('+area(a)+'㎡)':'');})(),
      // 도로명주소 — 건물만 양식의 소재지 칸(지번 아래 [도로명주소] 줄). 칸이 비면 토지 조회 때 받은 값(명세표와 같은 규칙)
      '건물_도로명':perJb?(text(first['도로명']).trim()||text(land.roadAddr).trim()):bldRoad()};
  }
}
function bldRoad(){return text(val('bt_roadAddr')).trim()||text((LANDS[0]||{}).roadAddr).trim();}
// 서류에 찍을 평가목적 — 평가구분 담보 + 평가목적 기본값이면 담보(arap_purpose_law.js, 2026-11-16)
// 인근 위치 설명 — 양식이 뒤에 「인근에 위치하는」을 붙이므로 칸 끝에 「인근」「인근에」「인근에 위치하는」을 써도 떼어 낸다(2026-12-01 사용자 「인근까지 써야 하나?」)
function nearPlace(s){return String(s==null?'':s).trim().replace(/\s*인근(?:에)?(?:\s*(?:위치하는|소재하는|위치하고|위치함|위치))?\s*$/,'').trim();}
window.nearPlace=nearPlace;
function tojiPurpose(){return window.arapPurposeDoc?window.arapPurposeDoc(val('ov_purpose'),val('ov_kind'),''):val('ov_purpose');}
function bldOnly(){return typeof BLD_ONLY!=='undefined'&&!!BLD_ONLY;}
// 건물만 평가(토지건물.html BLD_ONLY) — 토지 계산(공시지가·거래사례·그 밖의 요인) 없이 건물 원가법만으로 의견서 자료를 만든다.
// 양식(템플릿/건물 의견서(산출근거) 템플릿.hwpx)에는 토지 토큰이 없다. 감정평가액 = 건물가액.
function bldOnlyData(br){
  if(!(br.rows||[]).filter(function(r){return !r.out;}).length)throw new Error('건물평가 탭에서 건물 층별 목록(건축물대장)과 재조달원가를 먼저 입력해 주세요(모든 층이 평가외면 평가할 층이 없습니다).');
  var m={
    '소재지_동':dongAddr(),'인근위치설명':nearPlace(val('op_location'))||'[인근 위치 기입]','지대':val('g_daegu'),
    '평가구분':val('ov_kind'),'평가목적':tojiPurpose(),'기준시점':docDot(val('base_gijun')),'조사기간':docDot(val('base_josa')),
    '건물_합계면적':area(br.size),'건물가액':money(br.total),'감정평가액':money(br.total)
  };
  return {global:m,detail:m,parcels:[],subject:[],landGroup:false,landOnly:false,bldOnly:true,bldRoad:bldRoad(),standards:[],
    buildings:buildingMaps(br.rows||[]),appraisals:[],floors:(br.rows||[]).filter(function(r){return !r.out;}).map(floorMap),newCosts:newCostMaps(),trades:[],
    tradeNote:'',observed:!!br.observed,bldNote:bldNoteText(),extNote:bldExtText(br.rows),areaNote:bldExclText(br.rows),
    etcItems:Array.isArray(window.ETC_ITEMS)?window.ETC_ITEMS.map(function(s){return {text:text(s).trim(),user:typeof etcIsUser==='function'&&etcIsUser(s)};}).filter(function(x){return x.text;}):null};
}
function newCostMaps(){
  var rows=val('op_costRows').split(/\r?\n/).filter(function(s){return s.trim();});
  if(rows.length&&/^(분류(기호)?|기호)$/.test(rows[0].split('\t')[0].trim()))rows.shift();
  return rows.map(function(s){var a=s.split('\t'),m={};
    if(a.length<6||a.length>7)throw new Error('건물신축단가표는 분류기호·용도·구조·급수·표준단가·내용연수(·범위) 6~7열로 붙여넣어 주세요.');
    ['분류','용도','구조','급수','단가','내용연수','범위'].forEach(function(k,i){m['신축1_'+k]=text(a[i]).trim();});return m;
  });
}
// 의견서 표시(토지건물.html 사례 표 「의견서 표시」 체크, 2026-11-03) — 끈 사례는 빼고, 번호는 남은 사례끼리 차례로.
// 화면 함수가 없으면(옛 화면·단독 테스트) 종전과 같이 모두 넣고 화면 번호 그대로.
function opHid(kind,i){return typeof caseHidden==='function'&&caseHidden(kind,i);}
function tNo(i){return typeof docTradeNo==='function'?docTradeNo(i):i+1;}
function aNo(i){return typeof docApprNo==='function'?docApprNo(i):text((APPRS[i]||{}).no);}
function docCaseLabel(type,i){return type==='t'?'거래사례 #'+tNo(i):'평가사례 '+aNo(i);}
function opinionData(){
  var gs=window.GONGSI_RESULT,ga=window.GEORAE_RESULT||{};
  var br=(typeof bldResult==='function'?bldResult():null)||window.BLD_RESULT||{rows:[],total:0,size:0};
  if(bldOnly())return bldOnlyData(br);
  if(!gs||!gs.rows||!gs.rows.length||!gs.total)throw new Error('본건 토지와 공시지가기준법 계산을 먼저 입력해 주세요.');
  var etc=gs.etc,choice=etcCase(),choiceName=!choice?'':docCaseLabel(ETC.type,ETC.idx);
  var tm=etcTimeMeta(),selected=TRADES[GA.idx]||{},gt=(ga.rows||[])[0]||{};
  var date=docDot(val('base_gongsi'));
  var m={
    '소재지_동':dongAddr(),'인근위치설명':nearPlace(val('op_location'))||'[인근 위치 기입]','지대':val('g_daegu'),
    '평가구분':val('ov_kind'),'평가목적':tojiPurpose(),'기준시점':docDot(val('base_gijun')),'조사기간':docDot(val('base_josa')),
    '공시기준일':date,'공시지가_연도':date.slice(0,4),
    '공시시점_설명':[val('jb_region'),'('+date+'~'+docDot(val('base_gijun'))+')',val('jb_use')].filter(Boolean).join(' '),
    '공시시점_치':fixed(gs.rows[0].time,5),'공시시점_률':fixed((gs.rows[0].time-1)*100,3)+'%',
    '공시개별_의견':val('g_opinion'),'거래개별_의견':val('ga_opinion'),'그밖개별_의견':val('e_opinion'),
    '그밖_채택사례':choiceName,'그밖_사례기호':!choice?'':ETC.type==='t'?'#'+tNo(ETC.idx):aNo(ETC.idx),
    '그밖_사례단가':money(etc.source),'그밖_사정':fixed(etc.sajeong,3),'그밖_시점':fixed(etc.time,5),
    '그밖_지역':fixed(etc.area,3),'그밖_개별':fixed(etc.individual,3),'그밖_산출단가':money(etc.out1),
    '그밖_비교치':fixed(etc.ratio,2),'그밖_표준지_시점':fixed(etc.stdTime,5),'그밖_표준지_개별':fixed(etc.stdIndividual,3),
    '그밖_표준지현재':money(etc.out2),'그밖개별_계':fixed(typeof etcPanelFac==='function'?etcPanelFac():mul('.ef'),3),
    '그밖_시점설명':(tm?timeMetaLabel(tm):'')+') : '+fixed(etc.time,5),
    // 「2) 거래사례의 선정 및 그 이유」 문장 — '#2'만 적으면 무엇의 2번인지 안 보여서
    // 아래 표 머리(거래사례#1·#2·#3)와 같은 말로 '거래사례#2'로 내보낸다(2026-09-22 요청).
    '거래_선정범위':tradeScopeText(null,selected.date,val('base_gijun')),
    '거래_채택기호':TRADES[GA.idx]?'거래사례#'+tNo(GA.idx):'','거래_시점설명':timeMetaLabel(selected.timeMeta)||'('+docDot(selected.date)+'~'+docDot(val('base_gijun'))+')',
    '거래_시점률':gt.time==null?'':fixed((gt.time-1)*100,3)+'%','거래_시점':fixed(gt.time,5),
    '공시_시산가액':money(gs.total),'거래_시산가액':money(ga.total),'토지감정평가액':money(window.LAND_FINAL),
    // 합계 자리 — 공부면적/사정면적 각각. 공부면적은 산출근거 표에 나오는 필지만(전체 감정평가 외 필지는 뺀 evalGongbu — 없으면 종전 값)
    '토지_면적':area((gs.evalGongbu!=null?gs.evalGongbu:gs.gongbuSize)||gs.size),'토지_사정면적':area(gs.size),
    // Ⅳ 결정표 단가 — 여러 필지(일단지·묶기 아님)면 필지마다 달라 '-', 1필지·일단지는 단가 하나(괄호감정표와 같은 규칙)
    '공시_적용단가':typeof landUnitDoc==='function'?landUnitDoc():(gs.rows.every(function(r){return r.apply===gs.rows[0].apply;})?money(gs.applyUnit):'-'),
    '건물_합계면적':area(br.size),'건물가액':money(br.total),'감정평가액':money((window.LAND_FINAL||0)+br.total)
  };
  Object.assign(m,factors('그밖개별',[1,2,3,4,5,6].map(function(i){return val('e_f'+i);})),standardMap(STDS[etc.stdIdx]||{},etc.stdIdx));
  // ── 필지별 사례(토지건물.html L.etcPick·L.gaPick, 2026-10-21) ── 따로 고른 필지가 없으면 아래는 아무것도 바꾸지 않는다(종전과 같음)
  var own=typeof anyOwnCase==='function'&&anyOwnCase(),etcPairs=[],etcBlocks=null,etcRows=null,gaTimes=null,gaLabelOf={};
  if(own){
    // 그 밖의 요인 — 쓰인 「사례 × 표준지」 쌍마다 산정 내역. 첫 쌍을 기본 자리에, 둘 이상이면 산정 표를 쌍마다 반복(etcBlocks)
    etcPairs=etcPairsUsed(gs.rows).map(function(p){
      var c=p.type==='t'?TRADES[p.idx]:APPRS[p.idx],r={type:p.type,idx:p.idx,c:c},d=etcPairResult(r,p.std);
      var mm=Object.assign(standardMap(STDS[p.std]||{},p.std),factors('그밖개별',d.factors),{
        '그밖_사례단가':money(d.source),'그밖_사정':fixed(d.sajeong,3),'그밖_시점':fixed(d.time,5),'그밖_지역':fixed(d.area,3),
        '그밖_개별':fixed(d.individual,3),'그밖_산출단가':money(d.out1),'그밖_비교치':fixed(d.ratio,2),'그밖_표준지_시점':fixed(d.stdTime,5),
        '그밖_표준지_개별':fixed(d.stdIndividual,3),'그밖_표준지현재':money(d.out2),'그밖개별_계':fixed(d.individual,3),
        '그밖_시점설명':(c&&c.timeMeta?timeMetaLabel(c.timeMeta):'')+') : '+fixed(d.time,5),'그밖개별_의견':d.opinion,
        '표준지_공시지가':money(d.price)});
      var nos=p.rows.map(docNoOf).filter(function(v,k,a){return a.indexOf(v)===k;});
      return {label:docCaseLabel(p.type,p.idx),code:p.type==='t'?'#'+tNo(p.idx):aNo(p.idx),std:p.std,etc:p.etc,d:d,map:mm,nos:nos};});
    if(etcPairs.length){
      Object.assign(m,etcPairs[0].map);
      m['그밖_채택사례']=etcPairs.map(function(x){return x.label;}).filter(function(v,k,a){return a.indexOf(v)===k;}).join(', ');
      m['그밖_사례기호']=etcPairs[0].code;
      // 「라. 그 밖의 요인 보정치의 결정」 표 — 쌍마다 한 줄(표준지·사례·결정 보정치·적용 필지)
      if(etcPairs.length>1){
        etcRows=etcPairs.map(function(x){return {'표준지_기호':String.fromCharCode(65+x.std),'그밖_사례기호':x.code,'그밖_결정보정치':fixed(x.etc,2),'필지_번호':x.nos.join(', ')};});
        etcBlocks=etcPairs.map(function(x){return {map:x.map,d:x.d,daegu:typeof stdDaegu==='function'?stdDaegu(x.std):'',head:'■ '+x.label+' ↔ 표준지 '+String.fromCharCode(65+x.std)+' (기호 '+x.nos.join(', ')+')'};});
      }
    }
    // 거래사례비교법 — 필지마다 쓴 거래사례. 둘 이상이면 시점수정 표를 사례마다 한 줄, 개별요인 표 사례 칸은 필지별
    var gaUsed=[];(ga.rows||[]).forEach(function(r){if(!r.out&&r.caseIdx>=0&&gaUsed.indexOf(r.caseIdx)<0)gaUsed.push(r.caseIdx);});
    gaUsed.forEach(function(k){gaLabelOf[k]='거래사례#'+tNo(k);});
    if(gaUsed.length){
      var g0=TRADES[gaUsed[0]]||{},r0=(ga.rows||[]).find(function(r){return r.caseIdx===gaUsed[0]&&!r.out;})||{};
      m['거래_채택기호']=gaUsed.map(function(k){return gaLabelOf[k];}).join(', ');
      m['거래_시점설명']=timeMetaLabel(g0.timeMeta)||'('+docDot(g0.date)+'~'+docDot(val('base_gijun'))+')';
      m['거래_시점률']=r0.time==null?'':fixed((r0.time-1)*100,3)+'%';m['거래_시점']=fixed(r0.time,5);
      if(gaUsed.length>1)gaTimes=gaUsed.map(function(k){var c=TRADES[k]||{},r=(ga.rows||[]).find(function(x){return x.caseIdx===k&&!x.out;})||{};
        return {'거래_채택기호':gaLabelOf[k],'거래_시점설명':timeMetaLabel(c.timeMeta)||'('+docDot(c.date)+'~'+docDot(val('base_gijun'))+')',
          '거래_시점률':r.time==null?'':fixed((r.time-1)*100,3)+'%','거래_시점':fixed(r.time,5)};});
    }
  }
  // 계산표의 수동 공시지가 수정은 그 밖의 요인 표에만 적용한다.
  var detail=Object.assign({},m,{'표준지_공시지가':own&&etcPairs.length?etcPairs[0].map['표준지_공시지가']:money(etc.price)});
  // 묶기(일단지)면 필지들을 한 줄로 합쳐 내보낸다 — 지번은 「565-18 외 1필지」, 면적은 공부면적 합계/묶은 면적,
  // 단가·시산가액은 일단지 전체 값(화면 시산가액 표와 같은 한 줄). 명세표는 이와 달리 필지별 행을 유지한다.
  var group=(typeof isLandGroup==='function')&&isLandGroup()&&LANDS.length>1;
  // 일단지를 용도지역별로 나눴으면(zoneMode) 산출근거 표는 구역마다 한 줄 — gs.rows·ga.rows도 구역 순서다
  var zm=group&&typeof zoneMode==='function'&&zoneMode();
  // 묶음 필지(평가는 묶음·구역 줄이 대신) — 용도지역별로 나눴으면 필지 줄이 결과에 없으므로 필지 특성만
  var gset={},gi=group&&typeof grpIdx==='function'?grpIdx():(group?LANDS.map(function(_,i){return i;}):[]);gi.forEach(function(i){gset[i]=1;});
  var perParcel=LANDS.map(function(L,i){
    if(zm&&gset[i])return Object.assign(landMap(L,i),{'토지_사정면적':evalArea(L,null)});
    var pm=parcelMap(L,i,gs,ga),gr=rowOfKey(ga.rows,i);
    if(gaTimes&&gr&&gaLabelOf[gr.caseIdx])pm['거래_채택기호']=gaLabelOf[gr.caseIdx];   // 거래사례가 둘 이상이면 개별요인 표 사례 칸은 필지별
    return pm;});
  // 구분평가·평가외로 나눈 필지(토지건물.html isSub/isOut, 사용자 샘플 2026-10-19 구산동 1530-3):
  //  · 산출근거 표(개별요인·단가·시산가액)는 평가하는 줄만 — 감정평가 외 줄은 뺀다
  //  · 나눈 줄은 공부면적 칸을 비우고 비고에 사유(「하천 저촉 부분」). 개별요인 표 번호는 「1(하천 저촉)」, 단가·시산가액 표는
  //    번호를 비워 두고 원 필지 번호 칸과 세로로 합친다(parcelRuns → opinionXml)
  //  · 「평가대상 토지」 표는 필지마다 한 줄 — 사정면적은 그 필지에서 평가한 면적 합, 비고에 「일부 구분평가(286㎡)」 등
  var gub=typeof isSub==='function'&&typeof hasGubun==='function'&&hasGubun();
  var parcelRuns=[];
  if(gub){
    var shortWhy=function(L){return text(subReason(L)).replace(/\s*부분$/,'').trim()||'일부';};
    perParcel.forEach(function(m,i){var L=LANDS[i];
      if(!isSub(L))return;
      var pno=String(landParcelNo(i));
      m['토지_면적']='';m['필지_번호']='';m['공시개별_번호']=pno+'('+shortWhy(L)+')';m['토지_번호']=pno;
      if(!text(m['토지_비고']).trim()||m['토지_비고']==='-')m['토지_비고']=isOut(L)?'감정평가 외':'-';
      m._note=text(subReason(L)).trim();   // 시산가액 표 비고 칸(양식은 '-' 고정 글자)에 넣을 사유
    });
    perParcel.forEach(function(m,i){if(!isSub(LANDS[i]))m['필지_번호']=m['토지_번호']=m['공시개별_번호']=String(landParcelNo(i));});
    // 단가·시산가액 표에서 합칠 번호 칸 — 평가하는 줄 기준 [시작 줄, 줄 수]
    var evalIdx=LANDS.map(function(L,i){return isOut(L)?-1:i;}).filter(function(i){return i>=0;});
    evalIdx.forEach(function(i,k){
      if(isSub(LANDS[i]))return;
      var n=1;while(k+n<evalIdx.length&&isSub(LANDS[evalIdx[k+n]])&&landParentIdx(evalIdx[k+n])===i)n++;
      if(n>1)parcelRuns.push([k,n]);
    });
  }
  // ── 묶기(일단지) — 묶음 필지는 산출근거 표에서 한 줄(나누지 않음) 또는 구역 줄(용도지역별), 묶음 밖 필지는 필지 줄 그대로.
  // 줄 순서는 본건 토지 표 순서(묶음 줄은 첫 묶음 필지 자리) ──
  var zoneRuns=null,groupRun=null,parcels;
  if(group){
    var rep=typeof grpRep==='function'?grpRep():0,L0=LANDS[rep]||{},base=landMap(L0,rep);
    var gRows=gs.rows.filter(function(r){return gset[r.key];}),gaRows=(ga.rows||[]).filter(function(r){return gset[r.key];});
    var sumOf=function(rows,f){return rows.reduce(function(a,r){return a+(num(r[f])||0);},0);};
    var gGongbu=0;gi.forEach(function(i){gGongbu+=num(LANDS[i]['면적'])||0;});
    var jibun=text(L0['지번'])+(gi.length>1?' 외 '+(gi.length-1)+'필지':'');
    var grpMaps=zm?GZONES.map(function(Z,k){var pm=parcelMap(Z,'z'+k,gs,ga),gr=rowOfKey(ga.rows,'z'+k),no=zoneDocNo(k);
        ['소재지','지목','이용상황','형상','지세','도로','공시지가'].forEach(function(f){pm['토지_'+f]=base['토지_'+f];});
        pm['토지_지번']=jibun;pm['토지_용도지역']=zoneName(k);pm['토지_비고']='-';
        pm['토지_면적']=area(gGongbu);   // 공부면적은 묶음 전체 — 구역 줄에 걸쳐 한 칸으로 합친다(zoneRuns)
        pm['토지_번호']=pm['필지_번호']=pm['공시개별_번호']=no;
        if(gaTimes&&gr&&gaLabelOf[gr.caseIdx])pm['거래_채택기호']=gaLabelOf[gr.caseIdx];
        return pm;})
      :[(function(){var m=parcelMap(L0,rep,gs,ga);
        m['토지_지번']=jibun;m['토지_면적']=area(gGongbu);m['토지_사정면적']=area(sumOf(gRows,'size'));
        m['공시_시산가액']=money(sumOf(gRows,'total'));if(gaRows.length&&sumOf(gaRows,'total'))m['거래_시산가액']=money(sumOf(gaRows,'total'));
        m['토지_번호']=m['필지_번호']=m['공시개별_번호']=typeof groupWord==='function'?groupWord():'일단지';
        return m;})()];
    parcels=[];var put=false;
    LANDS.forEach(function(L,i){
      if(!gset[i]){var pm=perParcel[i];pm['토지_번호']=pm['필지_번호']=pm['공시개별_번호']=String(landParcelNo(i));parcels.push(pm);return;}
      if(put)return;put=true;
      if(zm)zoneRuns=[parcels.length,grpMaps.length];
      parcels=parcels.concat(grpMaps);});
    // 「평가대상 토지」 표 — 묶음 필지 줄의 공통 칸만 세로로 합친다(묶음 필지가 붙어 있을 때)
    if(gi.length>1&&gi[gi.length-1]-gi[0]+1===gi.length)groupRun=[gi[0],gi.length];
  }
  else parcels=gub?perParcel.filter(function(m,i){return !isOut(LANDS[i]);}):perParcel;
  // 「대상물건 개요 - 평가대상 토지」 표만은 일단지라도 **필지별 줄**로 나간다 —
  // 소재지·지번·지목·공부면적은 필지마다, 나머지(일련번호·사정면적·용도지역·도로교통·형상지세·공시지가·비고)는
  // 세로로 합친 한 칸(사정면적은 묶은 면적 전체). 산출근거 표들은 위 parcels대로 한 줄이다(2026-09-22 요청).
  var subject=group?perParcel.map(function(m,i){
      var o=Object.assign({},m);
      if(gset[i]&&i===gi[0])o['토지_사정면적']=area(sumOf(zm?gs.rows.filter(function(r){return isZoneKey(r.key);}):gRows,'size'));   // 합친 칸에 들어갈 값 = 묶은 면적 전체(지분이면 지분 면적)
      return o;})
    :gub?LANDS.map(function(L,i){
      if(isSub(L))return null;
      var o=Object.assign({},perParcel[i]),sz=function(k){return num((gs.rows[k]||{}).size);},ev=isOut(L)?0:sz(i),notes=[];
      if(isOut(L))notes.push('감정평가 외'+(subReason(L)?'('+subReason(L)+')':''));
      landSubIdx(i).forEach(function(k){var S=LANDS[k];if(!isOut(S))ev+=sz(k);
        notes.push((isOut(S)?'일부 감정평가 외':'일부 구분평가')+'('+area(sz(k))+'㎡)');});
      o['토지_사정면적']=isOut(L)?area(sz(i)):area(ev);
      var base=text(o['토지_비고']).trim();   // 전체 평가외 필지는 비고가 곧 사유 — 「감정평가 외(사유)」로만 적는다
      o['토지_비고']=[(base==='-'||isOut(L))?'':base].concat(notes).filter(Boolean).join(', ')||'-';
      return o;}).filter(Boolean)
    :perParcel;
  // _selected = 본건 필지 중 하나라도 이 표준지를 비교표준지로 고른 것(공시지가기준법 표의 '표준지' 칸)
  var standards=STDS.map(function(S,i){var used=gs.rows.map(function(r,j){
      if(r.stdIdx!==i||r.out)return null;   // 감정평가 외 줄은 표준지를 쓰지 않는다
      return docNoOf(r.key!=null?r.key:j);}).filter(function(v,k,a){return v&&a.indexOf(v)===k;});   // 나눈 줄은 원 필지 번호, 묶음은 「일단지」, 구역은 줄임말(중복 제거)
    var o=Object.assign(standardMap(S,i),{
    '필지_번호':used.join(', '),
    '그밖_결정보정치':fixed((gs.rows.find(function(r){return r.stdIdx===i;})||{}).etc,2),
    _selected:used.length>0
  });
    // 표준지별 시점수정(토지건물.html stdTimeOf, 2026-11-29) — 표준지가 둘 이상이면 「3) 시점수정」 표 줄마다 그 표준지의 지역·용도·변동률
    if(typeof stdJbOn==='function'&&stdJbOn()&&typeof stdTimeOf==='function'){
      var J=(S&&S.jb)||{},tf=stdTimeOf(i);
      o['공시시점_설명']=[J.reg||val('jb_region'),'('+date+'~'+docDot(val('base_gijun'))+')',J.use||val('jb_use')].filter(Boolean).join(' ');
      o['공시시점_치']=fixed(tf,5);o['공시시점_률']=fixed((tf-1)*100,3)+'%';
    }
    return o;});
  // 거래사례 개별요인 표는 번호 칸이 {{필지_번호}} — 나눈 줄도 번호가 보여야 하므로 개별요인 표 번호(「1(하천 저촉)」)로 바꾼 사본을 쓴다
  var parcelsGa=gub?parcels.map(function(x){return Object.assign({},x,{'필지_번호':x['공시개별_번호']});}):parcels;
  // 표준지별 지대(토지건물.html stdDaegu) — 평가하는 필지가 쓰는 표준지들의 지대가 둘 이상이면 비교항목 표를 지대마다
  var daeguBlocks=null;
  if(typeof stdDaegu==='function'&&STDS.length>1&&!group){
    var dmap=[];gs.rows.forEach(function(r,i){if(r.out)return;var d=stdDaegu(r.stdIdx),b=dmap.find(function(x){return x.daegu===d;});
      if(!b){b={daegu:d,stds:[],nos:[]};dmap.push(b);}
      var sl=String.fromCharCode(65+r.stdIdx);if(b.stds.indexOf(sl)<0)b.stds.push(sl);
      var no=String(typeof landParcelNo==='function'?landParcelNo(i):i+1);if(b.nos.indexOf(no)<0)b.nos.push(no);});
    if(dmap.length===1)m['지대']=dmap[0].daegu;
    if(dmap.length>1)daeguBlocks=dmap.map(function(b){return {daegu:b.daegu,label:'표준지 '+b.stds.join(', ')+' (기호 '+b.nos.join(', ')+')'};});
  }
  var etcDaegu=typeof stdDaegu==='function'?stdDaegu(own&&etcPairs.length?etcPairs[0].std:etc.stdIdx):'';
  var LD=window.LAND_DECIDED;
  return {landWeight:LD?{wa:LD.wa,wb:LD.wb,t1:LD.texts&&LD.texts.t1,t2:LD.texts&&LD.texts.t2}:null,global:m,detail:detail,etcDaegu:etcDaegu,etcBlocks:etcBlocks,daeguBlocks:daeguBlocks,etcRows:etcRows,gaTimes:gaTimes,parcels:parcels,parcelsGa:parcelsGa,subject:subject,landGroup:group,groupRun:groupRun,parcelRuns:parcelRuns,zoneRuns:zoneRuns,landOnly:typeof LAND_ONLY!=='undefined'&&!!LAND_ONLY,standards:standards,buildings:buildingMaps(br.rows||[]),
    appraisals:APPRS.map(function(a,i){return {a:a,i:i};}).filter(function(x){return apprHasData(x.a)&&!opHid('a',x.i);})
      .map(function(x){return appraisalMap(Object.assign({},x.a,{no:aNo(x.i)}));}),floors:(br.rows||[]).filter(function(r){return !r.out;}).map(floorMap),newCosts:newCostMaps(),
    trades:TRADES.map(function(c,i){return {data:c,index:i,no:tNo(i)};}).filter(function(x){return !opHid('t',x.index);}),stdSajeong:etc.stdSajeong,stdArea:etc.stdArea,
    // 거래사례 표 아래 한 줄 메모(관찰감가법 적용 설명 등) — 비어 있으면 아무것도 넣지 않는다
    tradeNote:text(val('g_tradeNote')).trim(),
    // 건물 관찰감가 체크 — 켜면 산출개요에 관찰감가 문장 + 잔가율 표에 실제·유효경과연수 두 열
    observed:!!br.observed,
    // 건물 재조달원가 보완 문구 — 「2) 보정단가」 문단 아래에 줄마다 한 문단
    bldNote:bldNoteText(),
    // 증축 문구 — 증축 표시 줄이 있으면 산출개요 감가수정 문장 뒤에
    extNote:bldExtText(br.rows),
    // 그 밖의 사항(6항) — 첫 탭 목록. 화면이 없으면(null) 양식 문단을 그대로 둔다. 빈 항목은 뺀다.
    // user = 양식 기본 문구가 아닌 것(끼워 넣었거나 고친 것) → 한글에서 빨간 글씨로 나가 검토하기 쉽게
    etcItems:Array.isArray(window.ETC_ITEMS)?window.ETC_ITEMS.map(function(s){return {text:text(s).trim(),user:typeof etcIsUser==='function'&&etcIsUser(s)};}).filter(function(x){return x.text;}):null};
}
// 「6. 그 밖의 사항」 아래 가·나·다 문단을 화면 목록으로 갈아 끼운다. 양식에는 토큰이 없으므로 제목을 찾아 그 아래
// 같은 문단모양(paraPrIDRef)이 이어지는 동안을 6항 본문으로 본다(가·빈줄·나·빈줄·다). 첫 항목 문단이 번호 런("가.")과
// 본문 런으로 나뉘어 있어 그 둘만 바꾸고, 항목 사이 빈 줄은 양식의 빈 문단을 복제한다. 한 항목 안의 줄바꿈은 번호 없는 문단.
var ETC_LABELS='가나다라마바사아자차카타파하';
function etcLabel(i){return (i<ETC_LABELS.length?ETC_LABELS[i]:String(i+1))+'.';}
function fillEtcSection(doc,items){
  if(!items)return;
  var ps=children(doc.documentElement,'p');
  var h=ps.findIndex(function(p){return /^6\.\s*그\s*밖의\s*사항/.test(p.textContent.trim());});
  if(h<0)return;
  var body=[],pr=null;
  for(var i=h+1;i<ps.length;i++){
    var p=ps[i];if(pr==null)pr=p.getAttribute('paraPrIDRef');
    if(p.getAttribute('paraPrIDRef')!==pr)break;
    body.push(p);
  }
  var isLabel=function(r){var t=descendants(r,'t')[0];return !!t&&/^[가-힣]\.\s*$/.test(t.textContent);};
  var item=body.find(function(p){return children(p,'run').some(isLabel);});
  if(!item)return;                                                  // 양식이 달라졌으면 손대지 않는다
  var sep=body.find(function(p){return !p.textContent.trim();});
  var anchor=body[body.length-1].nextSibling,parent=item.parentNode;
  body.forEach(function(p){p.remove();});
  // 사용자가 넣은 항목의 런은 markRun(r) 로 빨강 표시 — buildOpinion이 header.xml에 쌍둥이 글자모양을 만든 뒤 실제 id로 바꾼다.
  // (글자모양 목록은 끝에 이어 붙여 id 연속·itemCnt 일치 유지 — CLAUDE.md 위험 지점)
  var make=function(label,line,user){
    var c=item.cloneNode(true),runs=children(c,'run'),lab=runs.find(isLabel),txt=runs.filter(function(r){return r!==lab&&descendants(r,'t').length;}).pop();
    descendants(lab,'t').forEach(function(t,k){t.textContent=k?'':label;});
    if(txt)descendants(txt,'t').forEach(function(t,k){t.textContent=k?'':(label?' ':'')+line;});
    if(user)[lab,txt].forEach(function(r){if(r)markRun(r,'r');});
    clearLines(c);return c;
  };
  items.forEach(function(s,i){
    var it=typeof s==='string'?{text:s,user:false}:s;
    if(i&&sep){var b=sep.cloneNode(true);clearLines(b);parent.insertBefore(b,anchor);}
    text(it.text).split(/\r?\n/).forEach(function(line,k){parent.insertBefore(make(k?'':etcLabel(i),line,it.user),anchor);});
  });
}
// ── 글자모양 쌍둥이(색·굵게·밑줄) ──
// 본문 런의 charPrIDRef를 "TW:<r|b|u 조합>:<원래id>"로 표시해 두면, buildOpinion이 header.xml에 원래 글자모양과 그 속성만 다른
// 쌍둥이를 목록 끝에 추가하고(id 연속·itemCnt 일치 — 한글은 글자모양을 목록 순번으로 찾는다) 표시를 새 id로 바꾼다.
// r = 빨강(#FF0000), b = 굵게, u = 밑줄. 이미 표시된 런에 다시 표시하면 조합이 합쳐진다.
var HH='http://www.hancom.co.kr/hwpml/2011/head';
function markRun(run,flags){
  var cur=run.getAttribute('charPrIDRef')||'',m=/^TW:([rbu]*):(\d+)$/.exec(cur);
  var have=m?m[1]:'',id=m?m[2]:cur;
  var all=(have+flags).split('').filter(function(c,i,a){return 'rbu'.indexOf(c)>=0&&a.indexOf(c)===i;}).sort().join('');
  run.setAttribute('charPrIDRef','TW:'+all+':'+id);
}
function addTwinCharPrs(headerXml,sectionXmls){
  var need={};sectionXmls.forEach(function(x){(x.match(/charPrIDRef="TW:[rbu]*:\d+"/g)||[]).forEach(function(m){need[m.slice(16,-1)]=true;});});
  var keys=Object.keys(need);if(!keys.length)return {header:headerXml,sections:sectionXmls};
  var doc=new DOMParser().parseFromString(headerXml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('의견서 템플릿 header.xml을 읽을 수 없습니다.');
  var list=doc.getElementsByTagNameNS(HH,'charProperties')[0],prs=Array.from(list.getElementsByTagNameNS(HH,'charPr'));
  if(prs.length!==Number(list.getAttribute('itemCnt')))throw new Error('글자모양 itemCnt가 실제 개수와 다릅니다.');
  var next=prs.length,map={};
  keys.forEach(function(key){
    var parts=key.split(':'),flags=parts[0],id=parts[1];
    var src=prs.find(function(p){return p.getAttribute('id')===id;});if(!src)throw new Error('글자모양 '+id+' 없음');
    var twin=src.cloneNode(true);twin.setAttribute('id',String(next));
    if(flags.indexOf('r')>=0)twin.setAttribute('textColor','#FF0000');
    var ul=twin.getElementsByTagNameNS(HH,'underline')[0];
    if(flags.indexOf('b')>=0&&!twin.getElementsByTagNameNS(HH,'bold').length){
      var b=doc.createElementNS(HH,'hh:bold');                     // 위치는 밑줄 요소 앞(양식의 굵은 글자모양과 같은 순서)
      if(ul)twin.insertBefore(b,ul);else twin.appendChild(b);
    }
    if(flags.indexOf('u')>=0){
      if(!ul){ul=doc.createElementNS(HH,'hh:underline');ul.setAttribute('shape','SOLID');ul.setAttribute('color','#000000');twin.appendChild(ul);}
      ul.setAttribute('type','BOTTOM');
    }
    list.appendChild(twin);map[key]=String(next);next++;
  });
  list.setAttribute('itemCnt',String(next));
  var sections=sectionXmls.map(function(x){return x.replace(/charPrIDRef="TW:([rbu]*:\d+)"/g,function(m,key){return 'charPrIDRef="'+map[key]+'"';});});
  return {header:new XMLSerializer().serializeToString(doc),sections:sections};
}
// 런 하나의 글자 가운데 일부만 다른 글자모양으로 — 런을 앞·가운데·뒤 셋으로 쪼개고 가운데에 flags 표시
function emphasize(p,needle,flags){
  var runs=descendants(p,'run');
  for(var i=0;i<runs.length;i++){
    var ts=descendants(runs[i],'t');if(ts.length!==1)continue;
    var at=ts[0].textContent.indexOf(needle);if(at<0)continue;
    var run=runs[i],full=ts[0].textContent,mid=run.cloneNode(true),tail=run.cloneNode(true);
    ts[0].textContent=full.slice(0,at);
    descendants(mid,'t')[0].textContent=needle;markRun(mid,flags);
    descendants(tail,'t')[0].textContent=full.slice(at+needle.length);
    run.parentNode.insertBefore(mid,run.nextSibling);mid.parentNode.insertBefore(tail,mid.nextSibling);
    if(!full.slice(0,at))run.remove();if(!full.slice(at+needle.length))tail.remove();
    clearLines(p);return true;
  }
  return false;
}
function descendants(el,name){return Array.from(el.getElementsByTagNameNS(HP,name));}
function children(el,name){return Array.from(el.children).filter(function(n){return n.namespaceURI===HP&&n.localName===name;});}
// 을/를: 끝 글자 받침(숫자는 읽는 소리 — 0·1·3·6·7·8 받침 있음)
function josaEul(w){
  var c=String(w).replace(/[\s)\]"'’”]+$/,'').slice(-1);if(!c)return null;
  if(/[0-9]/.test(c))return '013678'.indexOf(c)>=0?'을':'를';
  // 영문 기호는 읽는 소리 — 받침 있는 건 F(에프)·L(엘)·M(엠)·N(엔)·R(알)뿐, 나머지(A 에이·B 비·C 씨 …)는 를 (2026-11-15 「평가사례 a을」 → 를)
  if(/[A-Za-z]/.test(c))return 'flmnr'.indexOf(c.toLowerCase())>=0?'을':'를';
  if(/[\u3260-\u327B]/.test(c))return '을';   // ㉠㉡㉢… 기역·니은·디귿… 모두 받침
  var k=c.charCodeAt(0)-0xAC00;if(k<0||k>11171)return null;
  return k%28?'을':'를';
}
function hasToken(el,k){return el.textContent.indexOf('{{'+k+'}}')>=0;}
function clearLines(el){descendants(el,'linesegarray').forEach(function(n){n.remove();});}
// 행별 토큰을 구분한 뒤 마지막에 한 번만 치환한다. 입력값 속 {{...}}는 재해석하지 않는다.
function scope(el,map,state){
  descendants(el,'t').forEach(function(t){
    t.textContent=t.textContent.replace(tokenRE,function(full,k){
      if(!Object.prototype.hasOwnProperty.call(map,k))return full;
      if(/개별_의견$/.test(k)){var q=t.parentNode;while(q&&q.localName!=='p')q=q.parentNode;if(q)q.setAttribute('ojust','1');}   // 의견 문단 → 양쪽 정렬(justifyOpinions)
      var key='__op'+(state.seq++);state.map[key]=text(map[k]);return '{{'+key+'}}';
    });
  });
}
// ── 지대별 개별요인 비교항목 (감정평가 실무 표준 항목표) ───────────────────────────
// [앞 표에 넣을 조건 3개 묶음, 뒤 표에 넣을 조건 묶음] — 각 조건은 [조건명, [[항목, 세항목], …]]
var FACTOR_ITEMS={
  '상업지대':[[
    ['가로조건',[['가로의 폭, 구조 등의 상태','폭,포장, 보도, 계통 및 연속성']]],
    ['접근조건',[['상업지역중심 및 교통시설과의 편의성','상업지역중심과의 접근성, 인근교통시설과의 거리 및 편의성']]],
    ['환경조건',[['고객의 유동성과의 적합성','고객의 유동성과의 적합성'],
                 ['인근환경','인근토지의 이용상황, 인근토지의 이용상황과의 적합성'],
                 ['자연환경','지반, 지질 등']]]
  ],[
    ['획지조건',[['면적, 접면, 너비, 깊이, 형상 등','면적, 접면너비, 깊이, 부정형지, 삼각지, 자루형 획지 등'],
                 ['방위, 고저 등','방위, 고저, 경사지'],
                 ['접면도로 상태','각지, 2면획지, 3면획지']]],
    ['행정적조건',[['행정상의 규제정도','용도지역, 지구, 구역 등, 용적제한, 고도제한, 기타규제(입체이용제한 등)']]],
    ['기타조건',[['기타','장래의 동향, 기타']]]
  ]],
  '주택지대':[[
    ['가로조건',[['가로의 폭, 구조 등의 상태','폭, 포장, 보도, 계통 및 연속성']]],
    ['접근조건',[['도심과의 거리 및 교통시설의 상태','인근 대중교통시설과의 거리 및 편의성'],
                 ['상가의 배치상태','인근 상가와의 거리 및 편의성'],
                 ['공공 및 편익시설의 배치상태','유치원, 초등학교, 공원, 병원, 관공서 등']]],
    ['환경조건',[['기상조건','일조, 습도, 온도, 통풍 등'],
                 ['자연환경','조망, 경관, 지반, 지질 등'],
                 ['인근환경','인근토지의 이용상황, 인근토지의 이용상황과의 적합성'],
                 ['공급 및 처리시설의 상태','상수도, 하수도, 도시가스 등'],
                 ['위험 및 혐오시설 등','변전소, 가스탱크, 오수처리장 등의 유무, 특별고압선 등과의 거리'],
                 ['재해발생의 위험성','홍수, 사태, 절벽붕괴 등'],
                 ['공해발생의 정도','소음, 진동, 대기오염 등']]]
  ],[
    ['획지조건',[['면적, 접면너비, 깊이, 형상 등','면적, 접면너비, 깊이, 부정형지, 삼각지, 자루형 획지 등'],
                 ['방위, 고저 등','방위, 고저, 경사지'],
                 ['접면도로 상태','각지, 2면획지, 3면획지']]],
    ['행정적조건',[['행정상의 규제정도','용도지역, 지구, 구역 등, 용적제한, 고도제한, 기타규제(입체이용제한 등)']]],
    ['기타조건',[['기타','장래의 동향, 기타']]]
  ]],
  '공업지대':[[
    ['가로조건',[['가로의 폭, 구조 등의 상태','폭, 포장, 보도, 계통 및 연속성']]],
    ['접근조건',[['판매 및 원료구입시장과의 위치관계','제품판매시장 및 원료구입시장과의 거리 및 접근성'],
                 ['노동력 확보의 난이','인근 인구수준, 노동력 확보의 용이성'],
                 ['관련 산업과의 관계','관련 산업 및 관련 시설과의 거리']]],
    ['환경조건',[['공급 및 처리시설의 상태','동력자원, 공업용수, 공장배수'],
                 ['자연환경','지반, 지질 등']]]
  ],[
    ['획지조건',[['면적, 형상 등','면적, 형상, 고저']]],
    ['행정적조건',[['행정상의 조장 및 규제정도','조장의 정도, 규제의 정도']]],
    ['기타조건',[['기타','장래의 동향, 기타']]]
  ]],
  // 농경·임야지대 — 사용자가 준 개별요인 표(2026-10-21): 농경 = 접근·자연·획지·행정·기타, 임야 = 접근·자연·행정·기타(획지 없음)
  '농경지대':[[
    ['접근조건',[['교통의 편부','취락과의 접근성, 농로의 상태']]],
    ['자연조건',[['일조 등','일조, 통풍 등'],
                 ['토양, 토질','토양, 토질의 양부'],
                 ['관개, 배수','관개의 양부, 배수의 양부']]]
  ],[
    ['획지조건',[['면적, 경사 등','면적, 경사도, 경사의 방향'],
                 ['경작의 편부','형상부정 및 장애물에 의한 장애의 정도']]],
    ['행정적조건',[['행정상의 조장 및 규제정도','보조금, 융자금 등 조장의 정도, 규제의 정도']]],
    ['기타조건',[['기타','장래의 동향, 기타']]]
  ]],
  '임야지대':[[
    ['접근조건',[['교통의 편부 등','인근지역과의 접근성, 인근취락과의 접근성, 임도의 배치·폭·구조 등, 반출지점까지의 거리, 반출지점에서 시장까지의 거리']]],
    ['자연조건',[['일조 등','일조, 통풍 등'],
                 ['지세, 방위 등','표고, 방위, 경사, 경사면의 위치, 경사의 굴곡'],
                 ['토양, 토질','토양, 토질의 양부']]]
  ],[
    ['행정적조건',[['행정상의 조장 및 규제정도','조장의 정도, 국·도립공원, 보안림 사방지 지정 등의 규제, 기타규제']]],
    ['기타조건',[['기타','장래의 동향, 기타']]]
  ]]
};
// '가로조건' → ['가로','조건'] 두 줄(원본 표와 같은 모양). '조건'으로 끝나지 않으면 한 줄.
function condLines(name){
  return /조건$/.test(name)&&name.length>2?[name.slice(0,-2),'조건']:[name];
}
// 셀 안의 문단을 lines 개수만큼 다시 만든다(첫 문단 서식을 그대로 복제).
function setCell(tc,lines){
  var ps=descendants(tc,'p'),first=ps[0];if(!first)return;
  var host=first.parentNode;
  var made=lines.map(function(t){
    var p=first.cloneNode(true);clearLines(p);
    var ts=descendants(p,'t');if(!ts.length)return null;
    ts[0].textContent=t;ts.slice(1).forEach(function(x){x.textContent='';});
    return p;
  }).filter(Boolean);
  ps.forEach(function(p){p.remove();});
  made.forEach(function(p){host.appendChild(p);});
}
// 개별요인 비교항목 표를 고른 지대의 항목으로 다시 짠다(머리글 행은 그대로).
function fillFactorTable(tbl,groups){
  var rows=children(tbl,'tr'),head=rows[0],body=rows.slice(1);
  var protoA=body.find(function(r){return children(r,'tc').length===3;});
  var protoB=body.find(function(r){return children(r,'tc').length===2;})||protoA;
  if(!protoA)return;
  var unit=Number(children(children(protoA,'tc')[1],'cellSz')[0].getAttribute('height'))||3401;
  var made=[];
  groups.forEach(function(g){
    var cond=g[0],items=g[1];
    items.forEach(function(it,i){
      var row=(i?protoB:protoA).cloneNode(true),cells=children(row,'tc');
      var off=cells.length===3?1:0;
      if(off){setCell(cells[0],condLines(cond));
        children(cells[0],'cellSpan')[0].setAttribute('rowSpan',String(items.length));
        children(cells[0],'cellSz')[0].setAttribute('height',String(unit*items.length));}
      setCell(cells[off],[it[0]]);setCell(cells[off+1],[it[1]]);
      cells.slice(off).forEach(function(c){children(c,'cellSz')[0].setAttribute('height',String(unit));});
      made.push(row);
    });
  });
  body.forEach(function(r){r.remove();});
  made.forEach(function(r){tbl.appendChild(r);});
  children(tbl,'tr').forEach(function(r,i){children(r,'tc').forEach(function(c){
    children(c,'cellAddr')[0].setAttribute('rowAddr',String(i));});});
  tbl.setAttribute('rowCnt',String(made.length+1));
  var headH=Number(children(children(head,'tc')[0],'cellSz')[0].getAttribute('height'))||unit;
  children(tbl,'sz')[0].setAttribute('height',String(headH+unit*made.length));
  clearLines(tbl);
}
// 거래사례 표에 사례 열을 늘린다(양식 3열 → count열). 마지막 사례 열을 복제해 토큰 번호({{거래3_…}}→{{거래4_…}})만 바꾸고,
// 사례 열 너비는 본문 폭(52,726) 안에 들어오도록 줄인다 — 4열이면 9,837씩, 표 전체 50,882(예시 문서와 같은 값).
var TRADE_PER_TABLE=4,TRADE_TABLE_WIDTH=50882;
function addTradeCols(tbl,count){
  var cur=Number(tbl.getAttribute('colCnt'));if(!(count+1>cur))return;
  var rows=children(tbl,'tr'),firstW=0;
  rows.forEach(function(tr,ri){
    var cells=children(tr,'tc'),src=cells[cells.length-1];
    if(!ri)firstW=Number(children(cells[0],'cellSz')[0].getAttribute('width'));
    for(var c=cur;c<=count;c++){
      var tc=src.cloneNode(true);
      children(tc,'cellAddr')[0].setAttribute('colAddr',String(c));
      var from='{{거래'+(cur-1)+'_',to='{{거래'+c+'_';
      descendants(tc,'t').forEach(function(t){if(t.textContent.indexOf(from)>=0)t.textContent=t.textContent.split(from).join(to);});
      tr.appendChild(tc);
    }
  });
  var caseW=Math.floor((TRADE_TABLE_WIDTH-firstW)/count);
  rows.forEach(function(tr){children(tr,'tc').forEach(function(tc){
    if(Number(children(tc,'cellAddr')[0].getAttribute('colAddr'))>0)children(tc,'cellSz')[0].setAttribute('width',String(caseW));});});
  tbl.setAttribute('colCnt',String(count+1));
  var sz=children(tbl,'sz')[0];if(sz)sz.setAttribute('width',String(firstW+caseW*count));
  clearLines(tbl);
}
// 표 오른쪽 끝의 빈 열을 지운다(거래사례가 3건이 안 되는 마지막 표 — 5건이면 #4·#5만 남기고 빈 열 삭제).
function dropCols(tbl,keep){
  var cols=Number(tbl.getAttribute('colCnt'));if(!(keep<cols))return;
  var lost=0;
  children(tbl,'tr').forEach(function(tr,ri){
    children(tr,'tc').forEach(function(tc){
      if(Number(children(tc,'cellAddr')[0].getAttribute('colAddr'))<keep)return;
      if(!ri)lost+=Number(children(tc,'cellSz')[0].getAttribute('width'));
      tc.remove();
    });
  });
  tbl.setAttribute('colCnt',String(keep));
  var sz=children(tbl,'sz')[0];
  if(sz&&lost)sz.setAttribute('width',String(Number(sz.getAttribute('width'))-lost));
}
function resizeRows(tbl,start,count,blockSize,maps,state){
  var rows=children(tbl,'tr'),oldHeight=Number(children(tbl,'sz')[0].getAttribute('height'));
  var height=function(rs){return rs.reduce(function(sum,r){return sum+Math.max(0,...children(r,'tc').map(function(c){
    return Number(children(c,'cellSz')[0].getAttribute('height'))/Number(children(c,'cellSpan')[0].getAttribute('rowSpan'));
  }));},0);};
  var oldRows=rows.slice(start,start+count),proto=rows.slice(start,start+blockSize),newRows=[];
  if(!maps.length){var empty={};(oldRows[0].textContent.match(tokenRE)||[]).forEach(function(k){empty[k.slice(2,-2)]='';});maps=[empty];}
  maps.forEach(function(map,mi){proto.forEach(function(r,ri){
    var clone=r.cloneNode(true);
    // 개별요인 표의 번호·사례 셀은 마지막 의견 행까지 세로 병합돼 있다.
    // 앞쪽 복제행은 한 행으로 닫고 마지막 복제행만 의견 행과의 병합을 유지한다.
    children(clone,'tc').forEach(function(c){
      var span=children(c,'cellSpan')[0],size=children(c,'cellSz')[0],old=Number(span.getAttribute('rowSpan'));
      if(start+ri+old>start+count&&mi<maps.length-1){var next=blockSize-ri;span.setAttribute('rowSpan',String(next));size.setAttribute('height',String(Math.round(Number(size.getAttribute('height'))*next/old)));}
    });
    scope(clone,map,state);clearLines(clone);tbl.insertBefore(clone,oldRows[0]);newRows.push(clone);
  });});
  oldRows.forEach(function(r){r.remove();});
  var all=children(tbl,'tr');all.forEach(function(r,i){children(r,'tc').forEach(function(c){children(c,'cellAddr')[0].setAttribute('rowAddr',String(i));});});
  tbl.setAttribute('rowCnt',String(all.length));
  children(tbl,'sz')[0].setAttribute('height',String(Math.round(oldHeight-height(oldRows)+height(newRows))));
  var host=tbl.parentNode;while(host&&!(host.namespaceURI===HP&&host.localName==='p'))host=host.parentNode;
  if(host)children(host,'linesegarray').forEach(function(n){n.remove();});
}
// 표 맨 아래 행을 복제해 합계 행을 붙인다 — 칸마다 첫 글자 조각에 값을 넣고 나머지는 비운다(열 순서대로 values).
function appendSumRow(tbl,values){
  var rows=children(tbl,'tr'),last=rows[rows.length-1],row=last.cloneNode(true);
  children(row,'tc').forEach(function(tc,i){
    var ts=descendants(tc,'t');
    if(ts.length){ts[0].textContent=values[i]==null?'':String(values[i]);ts.slice(1).forEach(function(t){t.textContent='';});}
    children(tc,'cellAddr')[0].setAttribute('rowAddr',String(rows.length));
  });
  descendants(row,'run').forEach(function(run){if(descendants(run,'t').length)markRun(run,'b');});   // 합계 행은 굵게
  clearLines(row);tbl.appendChild(row);
  tbl.setAttribute('rowCnt',String(rows.length+1));
  var h=Math.max.apply(null,children(row,'tc').map(function(c){return Number(children(c,'cellSz')[0].getAttribute('height'));}));
  var sz=children(tbl,'sz')[0];if(sz)sz.setAttribute('height',String(Number(sz.getAttribute('height'))+h));
  var host=tbl.parentNode;while(host&&!(host.namespaceURI===HP&&host.localName==='p'))host=host.parentNode;
  if(host)children(host,'linesegarray').forEach(function(n){n.remove();});
}
// 건물 개요 표 층별 줄(buildingMaps._runs) — 줄 높이를 낮추고(한 쪽에 들어가게), 공부면적·비고 칸을 넓히고(「1,147.70」「감정평가 외」 한 줄),
// 평가대상 비고 굵게 → 합계 줄(일련번호~용도 가로 합침) → 동마다 일련번호·소재지·사용승인일 세로 합침. 열 순서는 양식 그대로(0번호 1소재지 … 6승인일 7비고).
var BLD_ROW_H=3401;
function bldFloorRows(tbl,maps,state){
  var trs=children(tbl,'tr'),body=trs.slice(1,1+maps.length);
  var cellsAt=function(col){return descendants(tbl,'tc').filter(function(c){return children(c,'cellAddr')[0].getAttribute('colAddr')===String(col);});};
  var wOf=function(col){var c=cellsAt(col)[0];return c?Number(children(c,'cellSz')[0].getAttribute('width')):0;};
  var setW=function(col,w){cellsAt(col).forEach(function(c){children(c,'cellSz')[0].setAttribute('width',String(w));});};
  // 넓힐 칸: 공부면적(4) 5349, 비고(7) 7000까지 — 사용승인일(6, 6100까지) → 구조(2, 9000까지) → 소재지(1, 5043까지) → 용도(3, 6600까지) 순서로 덜어 온다
  [[4,5349],[7,7000]].forEach(function(t){var need=t[1]-wOf(t[0]);
    [[6,6100],[2,9000],[1,5043],[3,6600]].forEach(function(s){if(need<=0)return;var give=Math.min(need,Math.max(0,wOf(s[0])-s[1]));
      if(give>0){setW(s[0],wOf(s[0])-give);setW(t[0],wOf(t[0])+give);need-=give;}});});
  var sz=children(tbl,'sz')[0],saved=0;
  body.forEach(function(tr){var h=0;children(tr,'tc').forEach(function(c){var s=children(c,'cellSz')[0],old=Number(s.getAttribute('height'));h=Math.max(h,old);
    if(old>BLD_ROW_H)s.setAttribute('height',String(BLD_ROW_H));});saved+=Math.max(0,h-BLD_ROW_H);});
  if(sz&&saved)sz.setAttribute('height',String(Math.max(0,Number(sz.getAttribute('height'))-saved)));
  // 용도 「다가구주택(3가구)」처럼 괄호가 붙은 긴 말은 괄호 앞에서 두 줄로(칸이 좁아 「(3가 / 구)」로 끊기지 않게)
  body.forEach(function(tr){children(tr,'tc').forEach(function(c){
    if(children(c,'cellAddr')[0].getAttribute('colAddr')!=='3')return;
    // 칸 글자는 아직 자리표시({{__opN}}) — 값은 state.map에 있고 맨 끝에 채워진다
    var ts=descendants(c,'t');if(ts.length!==1)return;var km=/^\{\{(__op\d+)\}\}$/.exec(ts[0].textContent.trim());if(!km||!state)return;
    var mm=/^(.{3,}?)\s*(\([^()]+\))$/.exec(text(state.map[km[1]]).trim());if(!mm)return;
    var p=ts[0].parentNode;while(p&&!(p.namespaceURI===HP&&p.localName==='p'))p=p.parentNode;if(!p)return;
    var p2=p.cloneNode(true),k2='__op'+(state.seq++);state.map[km[1]]=mm[1];state.map[k2]=mm[2];
    descendants(p2,'t')[0].textContent='{{'+k2+'}}';p.parentNode.insertBefore(p2,p.nextSibling);clearLines(c);});});
  body.forEach(function(tr,i){if(!maps[i]._target)return;children(tr,'tc').forEach(function(c){
    if(children(c,'cellAddr')[0].getAttribute('colAddr')==='7')descendants(c,'run').forEach(function(run){if(descendants(run,'t').length)markRun(run,'b');});});});
  if(maps._sum){
    appendSumRow(tbl,['합계','','','',maps._sum.gongbu,maps._sum.size,'-','-']);
    var all=children(tbl,'tr'),last=all[all.length-1],tcs=children(last,'tc'),w=0;
    tcs.slice(0,4).forEach(function(c){w+=Number(children(c,'cellSz')[0].getAttribute('width'));});
    children(tcs[0],'cellSpan')[0].setAttribute('colSpan','4');children(tcs[0],'cellSz')[0].setAttribute('width',String(w));
    tcs.slice(1,4).forEach(function(c){c.remove();});
  }
  var keep={};for(var c=0;c<8;c++)keep[String(c)]=[0,1,6].indexOf(c)<0;
  maps._runs.forEach(function(rn){mergeRows(tbl,1+rn[0],rn[1],keep);});
}
// 일단지 — 늘어난 필지 행들에서 '공통' 열을 세로로 합친다.
// 한글 표는 합친 칸만 남기고(rowSpan=N) 아래 행의 같은 열 칸은 아예 없앤다(양식의 표준지 표와 같은 모양).
function mergeRows(tbl,start,n,keepCols){
  if(!(n>1))return;
  var rows=children(tbl,'tr').slice(start,start+n);
  if(rows.length<n)return;
  children(rows[0],'tc').forEach(function(tc){
    var col=children(tc,'cellAddr')[0].getAttribute('colAddr');
    if(keepCols[col])return;
    var span=children(tc,'cellSpan')[0],size=children(tc,'cellSz')[0];
    var h=Number(size.getAttribute('height'));
    rows.slice(1).forEach(function(r){
      children(r,'tc').forEach(function(c){
        if(children(c,'cellAddr')[0].getAttribute('colAddr')!==col)return;
        h+=Number(children(c,'cellSz')[0].getAttribute('height'));
        c.remove();
      });
    });
    span.setAttribute('rowSpan',String(n));
    size.setAttribute('height',String(h));
  });
  clearLines(tbl);
}
// 관찰감가를 안 쓰면 잔가율 표의 「유효경과연수」 열을 빼고 종전 양식(경과연수 한 열)으로 되돌린다.
// 열 너비도 종전 템플릿 값으로 — 합 48,821(2026-09-28 이전 양식과 같음).
var PLAIN_AGE_W=[3688,5840,11217,9236,4710,4710,4710,4710],EFF_COL=6;
function plainAgeCols(tbl){
  children(tbl,'tr').forEach(function(tr,ri){
    children(tr,'tc').forEach(function(tc){
      var ad=children(tc,'cellAddr')[0],c=Number(ad.getAttribute('colAddr'));
      if(c===EFF_COL){tc.remove();return;}
      if(c>EFF_COL){c--;ad.setAttribute('colAddr',String(c));}
      if(PLAIN_AGE_W[c])children(tc,'cellSz')[0].setAttribute('width',String(PLAIN_AGE_W[c]));
      if(!ri&&c===EFF_COL-1){var ts=descendants(tc,'t');if(ts.length>=2){ts[0].textContent='경과';ts[1].textContent='연수';}}   // '실제/경과연수' → '경과/연수'
    });
  });
  tbl.setAttribute('colCnt',String(Number(tbl.getAttribute('colCnt'))-1));
  var sz=children(tbl,'sz')[0];if(sz)sz.setAttribute('width',String(PLAIN_AGE_W.reduce(function(a,b){return a+b;},0)));
  clearLines(tbl);
}
function blankMap(el){var m={};(el.textContent.match(tokenRE)||[]).forEach(function(s){m[s.slice(2,-2)]='';});return m;}
// 표 밖 본문 문단 중 from이 든 문단을 to로 통째로(첫 글자 런에 넣고 나머지 런은 비움) + 줄배치 캐시 제거
function replacePara(doc,from,to){if(!to)return;
  descendants(doc,'p').filter(function(p){return p.parentNode===doc.documentElement&&p.textContent.indexOf(from)>=0;}).forEach(function(p){
    var ts=descendants(p,'t');if(!ts.length)return;ts[0].textContent=to;ts.slice(1).forEach(function(t){t.textContent='';});clearLines(p);});}
function replacePlain(root,from,to){descendants(root,'t').forEach(function(t){if(t.textContent.indexOf(from)>=0)t.textContent=t.textContent.split(from).join(to);});}
// 개별요인 표 열을 지대에 맞춘다(2026-10-21) — 양식은 6조건(가로·접근·환경·획지·행정적·기타). 농경지대는 가로 열을 빼고 환경 → 자연,
// 임야지대는 가로·획지 열을 뺀다. 표 전체 너비는 그대로 두고 뺀 너비를 남은 조건·계 열에 나눠 준다(양식 파일은 안 건드림, 출력 때만).
// first = 「가로조건」 열 번호(공시·거래 표 2, 그 밖의 요인 표 0)
var OP_FAC_SLOTS={'농경지대':[1,2,3,4,5],'임야지대':[1,2,4,5]};
function factorCols(tbl,daegu,first){
  var keep=OP_FAC_SLOTS[daegu];if(!keep)return;
  var drop=[0,1,2,3,4,5].filter(function(k){return keep.indexOf(k)<0;}).map(function(k){return first+k;});
  var rows=children(tbl,'tr'),cols=Number(tbl.getAttribute('colCnt'));
  var cs=function(tc){return {a:children(tc,'cellAddr')[0],sp:children(tc,'cellSpan')[0],sz:children(tc,'cellSz')[0]};};
  // 열 너비(머리 행은 칸마다 한 열) → 뺀 너비를 남은 조건·계 열에 나눔
  var oldW=[];children(rows[0],'tc').forEach(function(tc){var x=cs(tc);oldW[Number(x.a.getAttribute('colAddr'))]=Number(x.sz.getAttribute('width'));});
  var lost=0,newW=[];for(var c=0;c<cols;c++){if(drop.indexOf(c)>=0)lost+=oldW[c]||0;else newW.push(oldW[c]||0);}
  var nc=newW.length,share=nc-first,add=Math.floor(lost/share);
  for(var k=first;k<nc;k++)newW[k]+=add+(k===nc-1?lost-add*share:0);
  var before=function(c){return drop.filter(function(d){return d<c;}).length;};
  rows.forEach(function(tr,ri){var steal=0;
    children(tr,'tc').forEach(function(tc){
      var x=cs(tc),c=Number(x.a.getAttribute('colAddr')),n=Number(x.sp.getAttribute('colSpan'))||1;
      var inside=drop.filter(function(d){return d>=c&&d<c+n;}).length,nc0=c-before(c);
      if(inside===n){
        // 값 줄(둘째 필지부터는 ri 3, 5 …)의 빠지는 칸은 지운다. 옆 칸이 한 열짜리면 가져올 열이 없어 colSpan 0 칸이 생기고 한글이 PDF 변환에서 멈춘다(2026-12-14 이화동 2필지 농경지대)
        var nx=tc.nextElementSibling,nxSpan=nx&&nx.localName==='tc'?(Number(cs(nx).sp.getAttribute('colSpan'))||1):0;
        if(ri<2||nxSpan<2){tc.remove();return;}
        steal++;inside=0;   // 의견 줄의 「의견」 머리칸이 빠지는 열에 있으면 칸은 두고 옆 칸에서 한 열을 가져온다
      }else if(steal){nc0+=steal;inside+=steal;steal=0;}
      x.a.setAttribute('colAddr',String(nc0));n-=inside;x.sp.setAttribute('colSpan',String(n));
      var w=0;for(var q=nc0;q<nc0+n;q++)w+=newW[q]||0;x.sz.setAttribute('width',String(w));
    });});
  tbl.setAttribute('colCnt',String(nc));
  // 환경조건 → 자연조건(머리 칸 글자가 「환경 / 조건」 두 조각일 수 있어 칸 단위로 찾는다)
  if(keep.indexOf(2)>=0)children(rows[0],'tc').forEach(function(tc){if(tc.textContent.replace(/\s/g,'')!=='환경조건')return;
    var t=descendants(tc,'t').find(function(n){return n.textContent.indexOf('환경')>=0;});if(t)t.textContent=t.textContent.replace('환경','자연');});
  clearLines(tbl);
}
// 필지별 개별요인 표(공시·거래) — 필지들의 지대가 둘 이상이면 표를 지대마다 나눠(양식 표 문단 복제) 각자 열을 맞춘다
function factorTables(tbl,maps,state){
  var groups=[];maps.forEach(function(m){var d=m._daegu||'',g=groups.find(function(x){return x.d===d;});if(!g){g={d:d,maps:[]};groups.push(g);}g.maps.push(m);});
  if(!groups.length)groups=[{d:'',maps:maps}];
  var host=tbl;while(host.parentNode&&!(host.namespaceURI===HP&&host.localName==='p'))host=host.parentNode;
  var hosts=[host],last=host;
  groups.slice(1).forEach(function(){var c=host.cloneNode(true);last.parentNode.insertBefore(c,last.nextSibling);hosts.push(c);last=c;});   // 채우기 전에 복제
  groups.forEach(function(g,k){var t=k?descendants(hosts[k],'tbl')[0]:tbl;
    if(k)t.setAttribute('id',String(1900000000+state.seq++));
    resizeRows(t,1,2,2,g.maps,state);factorCols(t,g.d,2);});
}
function opinionXml(xml,data){
  // 「○○ 인근에 위치하는」 — 뒷말을 화면 칸(op_locationTail)대로(2026-11-27). 비우면 양식 그대로 「인근에 위치하는」
  var tail=String(val('op_locationTail')||'').trim();
  if(tail&&tail!=='인근에 위치하는')xml=xml.replace(/(\{\{인근위치설명\}\}<\/hp:t><\/hp:run><hp:run charPrIDRef="\d+"><hp:t>) 인근에 위치하는 /g,function(m,h){return h+' '+tail.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+' ';});
  if(window.arapPurposeLaw)xml=window.arapPurposeLaw(xml,tojiPurpose(),val('ov_kind'),{style:'toji',company:val('ov_client')});   // 자산재평가 → 「○○의 자산재평가 목적을 위한」 + 근거 외부감사법 + 기준가치 공정가치(2026-12-01) / 담보 → 「담보 목적의 감정평가임」 (arap_purpose_law.js)
  var doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('의견서 템플릿 XML을 읽을 수 없습니다.');
  var state={seq:0,map:Object.assign({},window.arapPurposeLaw?window.arapPurposeLaw.VALUES:{},{'재평가회사':String(val('ov_client')||'').trim()},data.global)};
  // 필지별 사례로 그 밖의 요인 「사례 × 표준지」 쌍이 둘 이상이면 「다. 그 밖의 요인 보정치 산정」(산정 표 ~ 개별요인 표)을 쌍마다 반복하고
  // 앞에 「■ 거래사례 #1 ↔ 표준지 A (기호 1, 2)」 한 줄을 붙인다. 표 행·열은 손대지 않고 양식 문단을 복제만 한다(양식 디자인 그대로).
  if(data.etcBlocks&&data.etcBlocks.length>1){
    var top=children(doc.documentElement,'p');
    var si=top.findIndex(function(p){return p.textContent.indexOf('{{그밖_사례단가}}')>=0;});
    var ei=top.findIndex(function(p){return p.textContent.indexOf('{{그밖개별_의견}}')>=0;});
    if(si>=0&&ei>=si){
      var block=top.slice(si,ei+1),after=top[ei].nextSibling;
      // 복제를 먼저 다 해 둔다 — 원본을 채운 뒤 복제하면 둘째 쌍부터 첫 쌍 값이 그대로 찍힌다
      var sets=data.etcBlocks.map(function(bk,bi){return bi===0?block:block.map(function(p){var c=p.cloneNode(true);doc.documentElement.insertBefore(c,after);return c;});});
      data.etcBlocks.forEach(function(bk,bi){
        var ps=sets[bi];
        var head=makeNoteP(doc,bk.head);if(head)doc.documentElement.insertBefore(head,ps[0]);
        ps.forEach(function(p){
          descendants(p,'tbl').forEach(function(t){if(!hasToken(t,'그밖_사례단가'))return;   // 표준지측 사정·지역 고정 칸('-')도 이 쌍 값으로
            var r2=children(t,'tr')[2];if(r2)[2,4].forEach(function(col,k){var tc=children(r2,'tc')[col],tt=tc&&descendants(tc,'t')[0];if(tt)tt.textContent=fixed(k?bk.d.stdArea:bk.d.stdSajeong,3);});});
          descendants(p,'tbl').forEach(function(t){if(hasToken(t,'그밖개별_가로'))factorCols(t,bk.daegu,0);});
          scope(p,bk.map,state);
        });
      });
    }
  }
  var tables=descendants(doc,'tbl');
  tables.filter(function(t){return hasToken(t,'그밖개별_가로');}).forEach(function(t){factorCols(t,data.etcDaegu,0);});   // 그 밖의 요인 개별요인 표 — 비교표준지 지대의 조건만
  insertBldNote(doc,data.bldNote);
  // 산출개요의 관찰감가 문장 — 체크 안 했으면 문단째 뺀다
  if(!data.observed)children(doc.documentElement,'p').forEach(function(p){
    if(!descendants(p,'tbl').length&&p.textContent.indexOf('관찰감가법을 병용')>=0)p.remove();});
  insertAreaNote(doc,data.areaNote);
  insertExtNote(doc,data.extNote);   // 증축 문구 — 관찰감가 문장(없으면 감가수정 문장) 뒤
  // 토큰으로 표를 식별한다. 표 번호나 XML 문자열 위치에 의존하지 않는다.
  tables.forEach(function(tbl){
    var rows=children(tbl,'tr');
    var picked=data.standards.filter(function(x){return x._selected;});
    if(hasToken(tbl,'토지_소재지')){
      // 일단지 — 필지별로 남길 열(소재지·지번·지목·공부면적)을 먼저 가려 두고, 행을 늘린 뒤 나머지 열을 합친다
      var keepCols=null,rowsNow=data.subject||data.parcels;
      if(data.landGroup&&data.groupRun){
        keepCols={};
        children(children(tbl,'tr')[1],'tc').forEach(function(tc){
          keepCols[children(tc,'cellAddr')[0].getAttribute('colAddr')]=/\{\{토지_(소재지|지번|지목|면적)\}\}/.test(tc.textContent);
        });
      }
      resizeRows(tbl,1,1,1,rowsNow,state);
      if(keepCols)mergeRows(tbl,1+data.groupRun[0],data.groupRun[1],keepCols);   // 묶음 필지 줄만
    }
    else if(hasToken(tbl,'표준지_소재지')){
      resizeRows(tbl,2,2,2,data.standards,state);
      // 표준지가 둘 이상이면 선정한 표준지 행(2행씩)은 굵게 — 어느 것을 썼는지 표에서 바로 보이게
      if(data.standards.length>1)data.standards.forEach(function(sd,i){if(!sd._selected)return;
        children(tbl,'tr').slice(2+2*i,4+2*i).forEach(function(r){descendants(r,'run').forEach(function(run){if(descendants(run,'t').length)markRun(run,'b');});});});
    }
    else if(hasToken(tbl,'건물_소재지')){
      // 건물만 양식 — 소재지 칸의 [도로명주소] 두 줄은 도로명주소가 없으면 뺀다
      if(hasToken(tbl,'건물_도로명')&&!data.bldRoad)descendants(tbl,'p').filter(function(p){
        return !descendants(p,'tbl').length&&(p.textContent.trim()==='[도로명주소]'||p.textContent.indexOf('{{건물_도로명}}')>=0);}).forEach(function(p){p.remove();});
      resizeRows(tbl,1,1,1,data.buildings.length?data.buildings:[blankMap(tbl)],state);
      if(data.buildings._runs)bldFloorRows(tbl,data.buildings,state);
    }
    else if(hasToken(tbl,'공시시점_설명'))resizeRows(tbl,1,1,1,data.standards,state);
    // 본건/표준지 개별요인 표: 필지마다 [요인 행 + 의견 행] 두 줄 묶음으로 늘린다(일련번호 칸은 두 줄 세로 병합)
    else if(hasToken(tbl,'공시개별_번호'))factorTables(tbl,data.parcels,state);   // 지대가 다르면 표를 나눔(임야지대 = 접근·자연·행정·기타)
    // 본건/거래사례 개별요인 표도 같은 구조 — 필지마다 [요인 행 + 의견 행]. ('필지_번호'를 쓰므로 아래 '필지_번호' 분기보다 먼저)
    else if(hasToken(tbl,'거래개별_가로'))factorTables(tbl,data.parcelsGa||data.parcels,state);
    else if(hasToken(tbl,'평사1_기호'))resizeRows(tbl,1,3,1,data.appraisals.length?data.appraisals:[blankMap(tbl)],state);
    else if(hasToken(tbl,'그밖_사례단가')){
      scope(tbl,data.detail,state);
      // 템플릿의 '-' 고정칸도 화면에서 바꾼 표준지 사정·지역 보정치와 맞춘다.
      [2,4].forEach(function(col,i){var t=descendants(children(rows[2],'tc')[col],'t')[0];t.textContent=fixed(i?data.stdArea:data.stdSajeong,3);});
    }
    else if(hasToken(tbl,'필지_번호')){
      // 그 밖의 요인 보정치 결정 표: 선정하지 않은 표준지는 빼고 선정한 표준지만(모두 미선정이면 양식 빈 행)
      var sisan=hasToken(tbl,'토지_면적')&&(hasToken(tbl,'공시_시산가액')||hasToken(tbl,'거래_시산가액'));
      var isGa=hasToken(tbl,'거래_시산가액');
      var gbak=hasToken(tbl,'그밖_사례기호');
      // 용도지역별 구역 — 공부면적 칸(일단지 전체)을 구역 줄에 걸쳐 합칠 열을 채우기 전에 찾아 둔다
      var zKeep=null;
      if(sisan&&!gbak&&data.zoneRuns){zKeep={};children(children(tbl,'tr')[1],'tc').forEach(function(tc){
        zKeep[children(tc,'cellAddr')[0].getAttribute('colAddr')]=tc.textContent.indexOf('{{토지_면적}}')<0;});}
      resizeRows(tbl,1,1,1,gbak?(data.etcRows||picked):data.parcels,state);   // 필지별 사례로 쌍이 둘 이상이면 결정 표는 쌍마다 한 줄
      // 토지만 — 시산가액 표(공시지가기준법·거래사례비교법)는 여러 필지면 맨 아래 합계 행(공부·사정면적 합계, 단가 '-', 시산가액 합계)
      if(sisan&&data.landOnly&&data.parcels.length>1)appendSumRow(tbl,[
        '합계',data.global['토지_면적'],data.global['토지_사정면적'],'-',isGa?data.global['거래_시산가액']:data.global['공시_시산가액'],'-']);
      // 구분평가로 나눈 필지 — 단가·시산가액 표의 번호 칸(첫 열)을 원 필지 줄과 나눈 줄에 걸쳐 세로로 합친다(사용자 샘플).
      // 합계 행은 마지막 줄을 복제하므로 합치기 전에 붙인다(합친 뒤 복제하면 번호 칸이 빠진 줄이 복제됨)
      // 시산가액 표 비고 칸(양식의 '-' 고정 글자) — 나눈 줄은 그 사유로(「하천 저촉 부분」)
      if(sisan)children(tbl,'tr').slice(1,1+data.parcels.length).forEach(function(tr,k){
        var note=(data.parcels[k]||{})._note;if(!note)return;
        var tc=children(tr,'tc').find(function(c){return children(c,'cellAddr')[0].getAttribute('colAddr')==='5';});
        var t=tc&&descendants(tc,'t')[0];if(t&&t.textContent.trim()==='-'){t.textContent=note;clearLines(tc);}
      });
      if(zKeep)mergeRows(tbl,1+data.zoneRuns[0],data.zoneRuns[1],zKeep);
      if(!gbak&&data.parcelRuns&&data.parcelRuns.length){
        var keep={};children(children(tbl,'tr')[1],'tc').forEach(function(tc){var col=children(tc,'cellAddr')[0].getAttribute('colAddr');keep[col]=col!=='0';});
        data.parcelRuns.forEach(function(rn){mergeRows(tbl,1+rn[0],rn[1],keep);});
      }
    }
    else if(hasToken(tbl,'층1_번호')){
      if(hasToken(tbl,'층1_유효경과연수')&&!data.observed)plainAgeCols(tbl);   // 토큰 칸이 빠지므로 행 채우기 전에
      resizeRows(tbl,1,5,1,data.floors.length?data.floors:[blankMap(tbl)],state);
    }
    // 거래사례비교법 시점수정 표 — 필지별로 거래사례를 둘 이상 쓰면 사례마다 한 줄
    else if(data.gaTimes&&hasToken(tbl,'거래_시점설명'))resizeRows(tbl,1,1,1,data.gaTimes,state);
    else if(hasToken(tbl,'신축1_분류')){
      var refs=data.newCosts;
      if(!refs.length){var b=blankMap(tbl);Object.keys(b).forEach(function(k){b[k]='[기입]';});refs=[b];}
      resizeRows(tbl,1,2,1,refs,state);
    }
  });
  // 거래사례 표 — 양식은 3열이지만 한 표에 최대 4건까지 넣는다(4건이면 열을 하나 늘려 4열 — 2026-09-19 예시 문서 기준).
  // 5건 이상은 같은 표를 이어 붙이되 고르게 나눈다(5건 → 3+2, 6건 → 3+3, 7건 → 4+3). 사례 번호는 원래 번호 보존.
  // 굵게는 토지단가 행만 — 복제(이어지는 표)보다 먼저 양식의 거래사례 표 전부를 고친다
  tables.filter(function(t){return hasToken(t,'거래1_소재지');}).forEach(plainTradeCols);
  tables.filter(function(t){return hasToken(t,'거래1_소재지');}).forEach(function(tbl){
    var host=tbl;while(host.parentNode&&!(host.namespaceURI===HP&&host.localName==='p'))host=host.parentNode;
    // 화면 비고 칸에 하나라도 적었으면 표에 '비 고' 행을 붙인다(복제 전에 붙여야 이어지는 표에도 들어감). 모두 비면 종전 양식 그대로.
    if(data.trades.some(function(t){return text(t.data&&t.data.note).trim();}))addTradeNoteRow(tbl);
    var n=data.trades.length,groups=Math.max(1,Math.ceil(n/TRADE_PER_TABLE)),per=Math.max(1,Math.ceil(n/groups)),last=host;
    for(var g=1;g<groups;g++){
      // 모든 복사본은 값 치환 전 원본을 사용한다(아래에서 일괄 scope).
      // 이어지는 표는 앞 표 아래에 끼어 페이지 경계에서 잘리지 않도록 새 페이지에서 시작한다.
      var copy=host.cloneNode(true);copy.setAttribute('pageBreak','1');last.parentNode.insertBefore(copy,last.nextSibling);last=copy;
    }
    var target=host;
    for(var g=0;g<groups;g++){
      var table=descendants(target,'tbl')[0],map={},items=data.trades.slice(g*per,(g+1)*per);
      table.setAttribute('id',String(1900000000+state.seq++));
      var cols=Math.max(3,items.length),edges=tradeEdgeMap(table);
      if(cols>3)addTradeCols(table,cols);
      for(var c=0;c<cols;c++){
        var item=items[c];
        Object.assign(map,tradeMap(item&&item.data,c+1));
        // 내용연수를 넘긴 사례는 값을 채우기 전(토큰이 남아 있을 때) 그 열의 감가 관련 칸을 빨강으로 표시
        if(item&&overAged(item.data))markAgedCol(table,c+1);
        var t=descendants(children(children(table,'tr')[0],'tc')[c+1],'t')[0];t.textContent=item?'거래사례#'+(item.no!=null?item.no:item.index+1):'';
      }
      scope(table,map,state);
      if(items.length)dropCols(table,items.length+1);   // 사례가 없는 뒤쪽 열은 빈칸으로 두지 않고 지운다
      fixTradeEdges(table,edges);                       // 맨 오른쪽 열만 오른쪽 선 없이(용도지역·지목 행 포함)
      var next=target.nextSibling;
      clearLines(target);target=next;
    }
    // 화면에서 적은 메모는 줄마다 한 문단으로, (여러 표로 나뉘었으면) 마지막 표 바로 아래에 붙인다
    if(data.tradeNote){
      var at=last;
      data.tradeNote.split(/\r?\n/).forEach(function(line){
        if(!line.trim())return;                         // 빈 줄은 건너뛴다
        line=line.trim();if(!/^※/.test(line))line='※ '+line;   // 표 아래 주석은 ※로 시작(이미 적었으면 그대로)
        var np=makeNoteP(doc,line);if(np){at.parentNode.insertBefore(np,at.nextSibling);at=np;}
      });
    }
  });
  // 개별요인 비교항목 표 — 화면에서 고른 지대의 항목으로 바꾼다(템플릿 원본은 상업지대).
  var daegu=text(data.global['지대'])||'상업지대',items=FACTOR_ITEMS[daegu]||FACTOR_ITEMS['상업지대'];
  var isItemTbl=function(t){var r=children(t,'tr')[0];return r&&r.textContent.replace(/\s/g,'')==='조건항목세항목';};
  // 표준지별 지대가 둘 이상이면(공장용지 → 공업지대, 임야 → 임야지대) 「(1) 개별요인 비교항목(○○지대)」 제목 + 항목 표 두 개를 지대마다 반복
  var dblocks=data.daeguBlocks&&data.daeguBlocks.length>1?data.daeguBlocks:null;
  if(dblocks){
    var top=children(doc.documentElement,'p');
    var hi=top.findIndex(function(p){return !descendants(p,'tbl').length&&p.textContent.indexOf('개별요인 비교항목(')>=0;});
    var tis=[];top.forEach(function(p,k){if(k>hi&&tis.length<2&&descendants(p,'tbl').some(isItemTbl))tis.push(k);});
    if(hi>=0&&tis.length===2){
      var blk=top.slice(hi,tis[1]+1),after=top[tis[1]].nextSibling;
      var sets=dblocks.map(function(b,k){return k===0?blk:blk.map(function(p){var c=p.cloneNode(true);doc.documentElement.insertBefore(c,after);return c;});});
      dblocks.forEach(function(b,k){var ps=sets[k],it=FACTOR_ITEMS[b.daegu]||FACTOR_ITEMS['상업지대'];
        replacePlain(ps[0],'개별요인 비교항목(상업지대)','개별요인 비교항목('+b.daegu+') — '+b.label);clearLines(ps[0]);
        var ts=[];ps.forEach(function(p){descendants(p,'tbl').forEach(function(t){if(isItemTbl(t))ts.push(t);});});
        ts.forEach(function(t,i){if(it[i])fillFactorTable(t,it[i]);});});
    }else dblocks=null;
  }
  if(!dblocks){
    tables.filter(isItemTbl).forEach(function(t,i){if(items[i])fillFactorTable(t,items[i]);});
    replacePlain(doc,'개별요인 비교항목(상업지대)','개별요인 비교항목('+daegu+')');
  }
  // 6. 그 밖의 사항 — 첫 탭 목록으로 가·나·다 문단을 갈아 끼운다(아래 평가목적 치환이 항목 문구에도 적용되도록 먼저).
  fillEtcSection(doc,data.etcItems);
  // 비교표준지 선정사유 — 표준지가 둘 이상이면 어느 것을 골랐는지 문장에 넣고(굵게·밑줄) 나머지는 양식 문구 그대로
  if(data.standards.length>1){var pk=data.standards.filter(function(x){return x._selected;}).map(function(x){return x['표준지_기호'];});
    if(pk.length){var label='표준지 '+pk.join(', ');
      descendants(doc,'p').some(function(p){var t=descendants(p,'t');
        if(t.length!==1||t[0].textContent.indexOf('같거나 비슷하여 비교표준지로 선정하였음')<0)return false;
        t[0].textContent=t[0].textContent.replace('같거나 비슷하여 비교표준지로 선정하였음','같거나 비슷한 '+label+'를 비교표준지로 선정하였음');
        return emphasize(p,label,'bu');});}}
  // 원본의 고정 샘플 문구 중 이미 앱에서 입력받는 항목을 연결한다. 법령·방법론 본문은 유지.
  // 기준시점근거 — 집합건물 감정평가서와 같은 문구(현장조사완료일인 → 대상물건의 가격조사를 완료한 날짜인, 미선택이면 의뢰일인)
  // 감칙 제9조 제2항 — 가격조사 완료일이 기준시점이면 본문, 미리 정한 날이면 단서. 건물만 양식부터(2026-12-23)
  if(data.bldOnly&&val('ov_gijunBasis')==='현장조사완료일인')replacePlain(doc,'제9조 제2항 단서 규정에 의거','제9조 제2항에 의거');
  replacePlain(doc,'귀 제시일인',(function(b){return b==='현장조사완료일인'?'대상물건의 가격조사를 완료한 날짜인':(b||'의뢰일인');})(val('ov_gijunBasis')));
  replacePlain(doc,'일반거래(시가참고)',tojiPurpose());
  if(window.arapPurposeLaw&&window.arapPurposeLaw.otherUse)replacePlain(doc,' 목적의 감정평가로서, 담보나 소송 등 다른 목적',' 목적의 감정평가로서, '+window.arapPurposeLaw.otherUse(tojiPurpose())+' 다른 목적');   // 담보 목적인데 「담보나 소송 등」(2026-11-16)
  replacePlain(doc,'한국부동산원, 2025년',val('op_costSource')||'[건물신축단가표 출처·연도 기입]');
  replacePlain(doc,'헙계','합계');
  // 토지감정평가액을 가중평균으로 정했으면(토지건물.html LAND_DECIDED, 2026-11-23) 「합리성 검토」·「토지감정평가액의 결정」 문장을 그에 맞게
  if(data.landWeight){var w=data.landWeight;
    // 「2) 시산가액의 합리성 검토」·「3) 토지감정평가액의 결정」 문단을 화면(2-2 탭)의 문구로 통째로 — 감칙 제12조 제3항 시산가액 조정
    replacePara(doc,'공시지가기준법에 의한 시산가액의 합리성이 인정됨.',w.t1);
    replacePara(doc,'공시지가기준법에 의한 시산가액을 토지감정평가액으로 결정하였음.',w.t2);}
  if(ETC.type==='a')replacePlain(doc,'상기와 같이 거래사례를 기준한','상기와 같이 평가사례를 기준한');
  descendants(doc,'p').filter(function(p){return p.parentNode===doc.documentElement;}).forEach(function(p){
    if(p.textContent.indexOf('본건은 ')===0&&/(토지( 및 건물의|의)?|건물의) 특성/.test(p.textContent)&&val('fn_opinion')){   // 토지 전용 양식은 '토지의 특성', 건물만 양식은 '건물의 특성'
      var ts=descendants(p,'t');if(ts.length){var fo=val('fn_opinion'),pu=tojiPurpose();if(pu)fo=fo.split('일반거래(시가참고) 목적으로서').join(pu+' 목적으로서');   // 기본 문구의 목적도 평가목적대로(담보 등, 2026-11-16)
      ts[0].textContent=fo;ts.slice(1).forEach(function(t){t.textContent='';});clearLines(p);}
    }
  });
  var missing=new Set();
  descendants(doc,'t').forEach(function(t){
    var old=t.textContent;
    t.textContent=old.replace(tokenRE,function(full,k){if(!Object.prototype.hasOwnProperty.call(state.map,k)){missing.add(k);return full;}return text(state.map[k]);});
    if(old!==t.textContent){var p=t.parentNode;while(p&&p.localName!=='p')p=p.parentNode;if(p){children(p,'linesegarray').forEach(function(n){n.remove();});
      if(/개별_의견\}\}/.test(old))p.setAttribute('ojust','1');}}   // 개별요인 의견 문단 표시 → justifyOpinions가 양쪽 정렬로(2026-12-22)
  });
  if(missing.size)throw new Error('연결되지 않은 의견서 항목: '+Array.from(missing).join(', '));
  // 채운 값의 줄바꿈(의견란 Enter, 2026-12-22) → 같은 문단 안 줄바꿈(lineBreak)
  descendants(doc,'t').forEach(function(t){
    if(t.children&&t.children.length||!/\n/.test(t.textContent))return;
    var parts=t.textContent.replace(/\r/g,'').split('\n');while(t.firstChild)t.removeChild(t.firstChild);
    parts.forEach(function(s,i){if(i)t.appendChild(doc.createElementNS(t.namespaceURI,(t.prefix?t.prefix+':':'')+'lineBreak'));t.appendChild(doc.createTextNode(s));});
    var p=t.parentNode;while(p&&p.localName!=='p')p=p.parentNode;if(p)children(p,'linesegarray').forEach(function(n){n.remove();});
  });
  // 조사 을/를 — 채운 값 바로 뒤 '을'·'를'을 끝 글자 받침대로(거래사례#1 → 을, #2 → 를). 한글·숫자·영문·원문자 기호를 판단, 그 밖은 양식 그대로.
  descendants(doc,'p').forEach(function(p){
    var ts=descendants(p,'t');
    ts.forEach(function(t,i){
      var m=t.textContent.match(/^(을|를)(?![가-힣])/);if(!m||!i)return;
      var prev=ts.slice(0,i).reverse().find(function(x){return x.textContent.length;});if(!prev)return;
      var j=josaEul(prev.textContent);if(j&&j!==m[1])t.textContent=j+t.textContent.slice(1);
    });
  });
  // 좁은 표 칸(시점수정 기호·개별요인 사례토지기호 등)의 「거래사례#1」은 「거래사례」 줄바꿈 「#1」 —
  // 칸 너비에 걸려 '#'만 윗줄에 남고 번호만 아랫줄로 떨어지지 않게(2026-12-02 사용자 요청). 넓은 칸(거래사례 표 머리)은 한 줄 그대로.
  descendants(doc,'tc').forEach(function(tc){
    var sz=children(tc,'cellSz')[0];if(!sz||Number(sz.getAttribute('width'))>9000)return;
    descendants(tc,'t').forEach(function(t){
      var m=/^((?:거래|평가)사례)\s*(#\w+)$/.exec(t.textContent.trim());if(!m)return;
      while(t.firstChild)t.removeChild(t.firstChild);
      t.appendChild(doc.createTextNode(m[1]));
      t.appendChild(doc.createElementNS(t.namespaceURI,(t.prefix?t.prefix+':':'')+'lineBreak'));
      t.appendChild(doc.createTextNode(m[2]));
      var p=t.parentNode;while(p&&p.localName!=='p')p=p.parentNode;if(p)children(p,'linesegarray').forEach(function(n){n.remove();});
    });
  });
  return new XMLSerializer().serializeToString(doc);
}
// 제목·소제목(1) / (1) / 가. / ■ / ㈀ …)이 쪽 끝에 혼자 남지 않게 「다음 문단과 함께」(keepWithNext)를 건다(2026-12-02 사용자 요청 —
// 「7) 토지단가의 결정」이 쪽 맨 아래에 남고 표는 다음 쪽). 본문과 같은 문단모양을 쓰는 제목이 많아 제목 문단만 복제본으로 바꾼다.
// 복제본은 반드시 paraProperties 맨 끝에 — 한글은 목록 순서로 읽어 중간에 끼우면 뒤 번호가 전부 밀려 서식이 깨진다.
var HEAD_RE=/^\s*(■|\([ㄱ-ㅎ]\)|[㈀-㈍]|\(\d+\)|\d+\)|\d+\.\s|[가-하]\.\s|[ⅠⅡⅢⅣⅤⅥⅦ]\.)/;
function keepHeadings(header,sections){
  var P=new DOMParser(),S=new XMLSerializer(),hd=P.parseFromString(header,'application/xml');
  // header.xml은 hh 네임스페이스라 descendants/children(HP 전용) 대신 localName으로 찾는다
  var all=function(el,n){return Array.from(el.getElementsByTagName('*')).filter(function(e){return e.localName===n;});};
  var kids=function(el,n){return Array.from(el.children).filter(function(e){return e.localName===n;});};
  var props=all(hd,'paraProperties')[0];if(!props)return {header:header,sections:sections};
  var byId={},next=0,clone={},n=0;
  kids(props,'paraPr').forEach(function(pp){var id=Number(pp.getAttribute('id'));byId[id]=pp;next=Math.max(next,id+1);});
  var out=sections.map(function(x){var doc=P.parseFromString(x,'application/xml'),hit=false;
    children(doc.documentElement,'p').forEach(function(p){   // 본문 바로 아래 문단만(표 안 글자 제외)
      if(descendants(p,'tbl').length||descendants(p,'pic').length)return;
      var t=descendants(p,'t').map(function(e){return e.textContent;}).join('');
      if(!HEAD_RE.test(t)||t.trim().length>45)return;
      var id=Number(p.getAttribute('paraPrIDRef')),pp=byId[id],bs=pp&&all(pp,'breakSetting')[0];
      if(!bs||bs.getAttribute('keepWithNext')==='1')return;
      if(clone[id]==null){var c=pp.cloneNode(true);c.setAttribute('id',String(next));all(c,'breakSetting')[0].setAttribute('keepWithNext','1');
        props.appendChild(c);clone[id]=next++;n++;}
      p.setAttribute('paraPrIDRef',String(clone[id]));hit=true;});
    return hit?S.serializeToString(doc):x;});
  if(!n)return {header:header,sections:sections};
  props.setAttribute('itemCnt',String(kids(props,'paraPr').length));
  return {header:S.serializeToString(hd),sections:out};
}
// 개별요인 의견 문단(ojust 표시)을 양쪽 정렬로(2026-12-22 사용자 요청 — 양식은 가운데 정렬). 문단모양을 복제해 paraProperties 맨 끝에 붙인다.
function justifyOpinions(header,sections){
  var P=new DOMParser(),S=new XMLSerializer(),hd=header?P.parseFromString(header,'application/xml'):null;
  var all=function(el,n){return Array.from(el.getElementsByTagName('*')).filter(function(e){return e.localName===n;});};
  var kids=function(el,n){return Array.from(el.children).filter(function(e){return e.localName===n;});};
  var props=hd&&all(hd,'paraProperties')[0],byId={},next=0,clone={},n=0;
  if(props)kids(props,'paraPr').forEach(function(pp){var id=Number(pp.getAttribute('id'));byId[id]=pp;next=Math.max(next,id+1);});
  var out=sections.map(function(x){if(x.indexOf('ojust=')<0)return x;var doc=P.parseFromString(x,'application/xml');
    descendants(doc,'p').forEach(function(p){if(!p.hasAttribute('ojust'))return;p.removeAttribute('ojust');
      var id=Number(p.getAttribute('paraPrIDRef')),pp=byId[id],al=pp&&all(pp,'align')[0];
      if(!al||al.getAttribute('horizontal')==='JUSTIFY')return;
      if(clone[id]==null){var c=pp.cloneNode(true);c.setAttribute('id',String(next));all(c,'align').forEach(function(a){a.setAttribute('horizontal','JUSTIFY');});
        props.appendChild(c);clone[id]=next++;n++;}
      p.setAttribute('paraPrIDRef',String(clone[id]));});
    return S.serializeToString(doc);});
  if(!n)return {header:header,sections:out};
  props.setAttribute('itemCnt',String(kids(props,'paraPr').length));
  return {header:S.serializeToString(hd),sections:out};
}
// 모든 표 칸 높이를 85%로(2026-12-22 사용자 요청 — 전반적으로 높아 보임). 머리 chapter 상자(높이 1000 미만)와 그림 칸은 그대로.
var TBL_SHRINK=0.85;
function shrinkTables(x){
  var doc=new DOMParser().parseFromString(x,'application/xml'),hit=false;
  descendants(doc,'tbl').forEach(function(tbl){
    if(descendants(tbl,'pic').length)return;
    var cs=descendants(tbl,'cellSz');
    if(!cs.some(function(c){return Number(c.getAttribute('height'))>=1000;}))return;
    cs.forEach(function(c){c.setAttribute('height',String(Math.round(Number(c.getAttribute('height'))*TBL_SHRINK)));});
    var sz=children(tbl,'sz')[0];if(sz)sz.setAttribute('height',String(Math.round(Number(sz.getAttribute('height'))*TBL_SHRINK)));
    hit=true;});
  return hit?new XMLSerializer().serializeToString(doc):x;
}
async function buildOpinion(b64,data){
  var A=window.ArapCheonggu,bin=atob(b64),bytes=Uint8Array.from(bin,function(c){return c.charCodeAt(0);});
  var entries=await A.parseZip(bytes.buffer),dec=new TextDecoder(),enc=new TextEncoder();
  var secs=entries.filter(function(e){return /^Contents\/section\d+\.xml$/.test(e.name);});
  if(!secs.length)throw new Error('의견서 본문이 없는 템플릿입니다.');
  var xmls=secs.map(function(e){return opinionXml(dec.decode(e.data),data);});
  // 표시해 둔 글자모양 쌍둥이(빨강·굵게·밑줄)를 header.xml에 추가하고 본문 표시를 실제 id로
  var head=entries.find(function(e){return e.name==='Contents/header.xml';});
  if(head){var r=addTwinCharPrs(dec.decode(head.data),xmls);head.data=enc.encode(r.header);xmls=r.sections;}
  // 표 테두리 통일(겉 0.4mm·본문 #A6A6A6·본문 줄 사이 0.12mm — 사용자 서식 2026-11-23, arap_tbl_border.js)
  if(head&&window.ArapTblBorder){var tb=ArapTblBorder.apply(dec.decode(head.data),xmls);head.data=enc.encode(tb.header);xmls=tb.sections;}
  if(head){var kh=keepHeadings(dec.decode(head.data),xmls);head.data=enc.encode(kh.header);xmls=kh.sections;}
  var jo=justifyOpinions(head?dec.decode(head.data):null,xmls);if(head)head.data=enc.encode(jo.header);xmls=jo.sections;
  xmls=xmls.map(shrinkTables);
  secs.forEach(function(e,i){e.data=enc.encode(xmls[i]);});
  // 미리보기에는 원본 템플릿의 토큰이나 예전 샘플이 남지 않게 한다.
  entries=entries.filter(function(e){return e.name!=='Preview/PrvImage.png';});
  var preview=entries.find(function(e){return e.name==='Preview/PrvText.txt';});
  if(preview)preview.data=new TextEncoder().encode('감정평가액의 산출근거 및 결정의견\n감정평가액 '+data.global['감정평가액']+'원');
  var mi=entries.findIndex(function(e){return e.name==='mimetype';});if(mi>0)entries.unshift(entries.splice(mi,1)[0]);
  return A.createZipStored(entries);
}
window.ArapTojiOpinion={data:opinionData,build:buildOpinion,xml:opinionXml,keepHeadings:keepHeadings,buildings:buildingMaps};
window.downloadOpinion=async function(){
  var btn=document.getElementById('btnOpinion'),status=document.getElementById('op_status');
  btn.disabled=true;status.textContent='의견서를 만드는 중…';
  try{
    calcGongsi();renderBldCalc();calcFinal();
    var data=opinionData(),b64=await fetchTplB64(typeof opinionTplPath==='function'?opinionTplPath():'템플릿/토건 의견서(산출근거) 템플릿.hwpx');
    var bytes=await buildOpinion(b64,data);
    window.ArapCheonggu.triggerDownload(bytes,'3. 의견서(산출근거)_'+(val('ov_client')||'의뢰인')+'.hwpx');
    status.textContent='의견서를 받았습니다. 한글에서 의견 문구'+(!val('op_location')||!data.newCosts.length?'와 [기입] 표시':'')+'를 확인하세요.';
  }catch(e){console.error('의견서 생성 실패',e);status.textContent='의견서 생성 실패: '+e.message;}
  finally{btn.disabled=false;}
};
})();
