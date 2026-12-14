/*
  온결 공용 지도 엔진 (arap_map.js)  →  window.ArapMap

  하는 일: 소재지 문자열 → 브이월드 주소검색으로 위·경도 → Leaflet 지도에 색깔 핀.
  쓰는 곳: 토지건물.html(위치도 탭), 거래사례 지도 페이지(p9v3xk2m), 집합건물(s3r86w8a ③ 위치도).
  ※ 이 파일을 고치면 두 화면 모두에 반영된다. 반대로 한쪽에서만 필요한 건 여기 넣지 말 것.

  쓰는 방법 — <script src="arap_map.js"></script> 뒤에
    var M = ArapMap.create({
      box:'mapBox',              // 지도가 들어갈 빈 div의 id (높이를 CSS로 줘야 함)
      status:'mapStatus',        // (선택) 상태줄 element id
      miss:'mapMiss',            // (선택) 못 찾은 항목 안내 element id
      baseSel:'mapBaseSel',      // (선택) 바탕지도 <select> id — 값 kakao/kakaoSky/Base/Satellite/Hybrid/osm
                                 //   kakao·kakaoSky = 카카오맵(지적선 체크 → 카카오 지적편집도, 용도지역 도면은 브이월드에서만)
      kakaoKey:'...',            // (선택) 카카오 JavaScript 키 — 없으면 기본 키
      cadastre:'mapCadastre',    // (선택) 지적선 체크박스 id
      zoning:'mapZoning',        // (선택) 용도지역 체크박스 id
      key:function(){...},       // 브이월드 키를 주는 함수
      onSave:function(){...}     // 좌표가 바뀌었을 때(핀 드래그·조회 성공) 호출 — 저장용
    });
    M.open();                    // 지도 띄우기(처음이면 Leaflet 내려받기) + 새로고침
    M.refresh(items, force);     // items = [{o, kind, label, color, loc, region, pick}]
    M.setVisible({'평가사례':false});  // 분류(kind)별 보이기/숨기기 — 화면 위치는 그대로 두고 다시 그린다
                                      //   준 분류만 바뀌고 나머지는 그대로. 숨겨도 항목·좌표는 남는다.
       o      : 좌표를 붙여 둘 객체 — 조회 결과를 o._xy 에 넣는다(호출한 쪽이 저장하면 됨)
       kind   : '본건' 같은 분류 (팝업에 표시, '본건'이면 거리 기준점이 된다)
       label  : 핀 이름표
       labelGroup : 같은 값인 항목의 경계는 모두 표시하고 이름표는 하나만 표시(선택)
       boundaryLeader : 화살촉이 중심 대신 실제 필지 경계를 가리킴(선택)
       color  : 핀 색
       loc    : 소재지 문자열
       region : 시·군·구가 없을 때 앞에 붙일 지역(본건 시군구) — 없으면 ''
       pick   : true면 굵게 강조 + 필지 안쪽을 옅게 칠한다(안 주면 테두리만)
       lines  : (선택) 말풍선 줄 목록 — 주면 이름표가 「label(굵게) + 줄마다 한 줄」 말풍선이 된다
       num    : (선택) true면 이름표를 핀 색으로 채운 동그라미 + 흰 글씨(번호 「1」「2」…)로 그린다
       labelHidden : (선택) true면 이름표·화살표를 그리지 않는다(필지·점은 그대로)
       onCloseLabel : (선택) 말풍선 오른쪽 위 ✕를 누를 때 부를 함수(it) — 숨김 저장은 호출한 쪽이. 한 줄 이름표면 마우스를 올릴 때만 ✕가 보인다
       closeTitle : (선택) ✕에 마우스를 올렸을 때 설명(기본 「이 말풍선 끄기」)
       leaderLabel : (선택) 점 핀(필지 도형 없음)도 필지처럼 이름표를 끌어 옮기고 이름표 → 점 화살표를 긋는다
                     (옮긴 자리 = _xy.labOff, 두 번 누르면 제자리). 집건 사례·전례(2026-11-24). 안 주면 종전 점 핀
    M.restyle(items)             // 좌표는 그대로 두고 이름표만 새로 그린다(화면 위치 유지 — 말풍선 켜기/끄기·내용 변경용)

  좌표는 `o._xy = {x:경도, y:위도, addr, q:조회에 쓴 질의문, manual:직접 옮김}`.
  평가사가 화면에서 정한 것도 같은 _xy 에: labOff(이름표 자리, 화면 px) · labScale(이름표 크기) ·
  tipLL(필지 이름표의 화살촉을 끌어다 놓은 땅 위 점 [위도,경도], 2026-12-08 — 확대·축소해도 같은 곳을 가리킨다).
  `_xy.q`가 지금 만든 질의문과 같으면 다시 조회하지 않는다(통신 아낌 + 직접 옮긴 핀 보존).
  ※ 항목 객체에 `_`로 시작하는 키를 넣으므로, 그 객체의 "내용 있음" 판정에서 `_` 키는 빼야 한다.
*/
(function(){
'use strict';

var LEAFLET_JS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
var LEAFLET_CSS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
var SEARCH_BASE='https://api.vworld.kr/req/search';
var DATA_BASE='https://api.vworld.kr/req/data';
// 카카오맵 — 바탕지도 선택지 'kakao'(일반)·'kakaoSky'(스카이뷰). JavaScript 키는 원래 공개용이고
// 카카오 개발자 사이트에 등록한 도메인에서만 동작한다(2026-09-27 사용자 발급). opt.kakaoKey로 바꿀 수 있다.
var KAKAO_KEY='e87432a91ba0c8c347a82ea98805c1b5';
var KAKAO_SDK='https://dapi.kakao.com/v2/maps/sdk.js';
var loading=null,kloading=null;

// 핀 모양 — 필지 도형이 있으면 테두리 + 화살표 이름표, 없으면 색 원 + 이름표.
// 지도 위에서 글자가 묻히지 않게 흰 바탕을 깐다.
var CSS=[
'.mkr{position:relative;width:0;height:0;}',
'.mkr .dot{position:absolute;left:-8px;top:-8px;width:16px;height:16px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);}',
'.mkr.pick .dot{width:22px;height:22px;left:-11px;top:-11px;border-width:4px;}',
'.mkr .lab{position:absolute;left:11px;top:-10px;white-space:nowrap;font-size:calc(11.5px * var(--ls,1));font-weight:700;color:#0f172a;background:rgba(255,255,255,.9);border-radius:3px;padding:1px 5px;box-shadow:0 1px 3px rgba(0,0,0,.25);}',
'.mkr.pick .lab{left:14px;background:#0f172a;color:#fff;}',
// 필지형: 이름표를 옆으로 빼고 화살표로 필지를 가리킨다(줌과 무관한 고정 픽셀 위치)
'.mkr.par .ldr{position:absolute;overflow:visible;pointer-events:none;z-index:1;}',
// 화살촉 손잡이(2026-12-08) — 투명한 원이 화살촉을 덮어 잡기 쉽게. 올리면 점선 원으로 「잡을 수 있음」을 보여 준다
'.mkr.par .ldr .tiph{pointer-events:all;cursor:move;fill:transparent;}',
'.mkr.par .ldr .tiph:hover,.mkr.par .ldr .tiph.on{fill:rgba(255,255,255,.55);stroke:currentColor;stroke-width:1.6;stroke-dasharray:3 2;}',
// z-index로 이름표를 화살표 위에 올린다 — 안 그러면 선이 글자를 가로지른다
'.mkr.par .lab{transform:translate(-50%,-50%);border:1.5px solid currentColor;background:#fff;padding:calc(2px * var(--ls,1)) calc(7px * var(--ls,1));font-size:calc(12px * var(--ls,1));z-index:2;}',
'.mkr.par.pick .lab{background:#0f172a;color:#fff;border-color:#0f172a;}',
// 번호 동그라미(it.num, 2026-12-07 위치도 본건 여러 곳 ①②③④) — 핀 색으로 채운 원 + 흰 숫자(부동산 지도처럼)
'.mkr .lab.num,.mkr.par .lab.num,.mkr.par.pick .lab.num{color:#fff;border:2px solid #fff;border-radius:999px;min-width:calc(24px * var(--ls,1));height:calc(24px * var(--ls,1));line-height:calc(20px * var(--ls,1));padding:0 calc(5px * var(--ls,1));text-align:center;font-size:calc(13px * var(--ls,1));font-weight:800;box-shadow:0 1px 4px rgba(0,0,0,.45);box-sizing:border-box;}',
// 말풍선(lines가 있는 이름표) — 첫 줄 굵게, 다음 줄부터 내용. ✕는 그 말풍선만 끈다
'.mkr .lab.bub{white-space:nowrap;text-align:left;line-height:1.35;padding:calc(3px * var(--ls,1)) calc(9px * var(--ls,1)) calc(4px * var(--ls,1)) calc(8px * var(--ls,1));font-weight:600;color:#0f172a;}',
'.mkr .lab.bub{border:1.5px solid;}',
'.mkr.pick .lab.bub{color:#fff;}',   // 선정(채운 점) 말풍선 = 진한 바탕 흰 글씨(필지 말풍선 .par.pick과 같게, 2026-11-16 집건 사례)
'.mkr .lab.bub b{display:block;font-weight:800;padding-right:14px;}',
'.mkr .lab.bub .ln{display:block;font-weight:500;font-size:.96em;}',
// 점 핀 + 화살표 이름표(leaderLabel) — 점을 화살표 위에 올려 화살촉이 점 가장자리에 닿아 보이게
'.mkr.dl .dot{z-index:1;}',
'.mkr .lab .lx{position:absolute;right:1px;top:0;padding:0 4px;font-size:.92em;font-weight:700;color:#94a3b8;cursor:pointer;}',
'.mkr .lab .lx:hover{color:#dc2626;}',
// 한 줄 이름표(본건 등)의 ✕(2026-12-14) — 오른쪽 위 모서리 밖 작은 동그라미, 마우스를 올릴 때만 보인다(캡처에 안 찍히게)
'.mkr .lab .lt{font-weight:inherit;}',
'.mkr .lab .lx.lxp{right:-9px;top:-9px;width:16px;height:16px;padding:0;border-radius:50%;background:#fff;border:1px solid #94a3b8;color:#475569;font-size:10px;line-height:14px;text-align:center;opacity:0;transition:opacity .12s;}',
'.mkr .lab:hover .lx.lxp{opacity:1;}',
'.mkr .lab .lx.lxp:hover{color:#fff;background:#dc2626;border-color:#dc2626;}',
// 크기 조절 손잡이(2026-11-13) — 이름표 오른쪽 아래 모서리. 끌면 글자·말풍선이 같이 커지고 작아진다(it.xy.labScale에 저장)
'.mkr .lab .lgrip{position:absolute;right:-6px;bottom:-6px;width:12px;height:12px;border-radius:2px;background:#2563eb;border:2px solid #fff;box-shadow:0 0 0 1px #2563eb;cursor:nwse-resize;opacity:0;transition:opacity .12s;}',
'.mkr .lab:hover .lgrip,.mkr .lab.resizing .lgrip{opacity:1;}',
// 세밀 확대(2026-11-23): 카카오 덮개를 정수 레벨 사이에서 CSS로 키우고 줄인다. 이름표·핀은 반대로 줄여 화면 크기 그대로
'.arap-kmap .mkr{transform:scale(var(--kzs,1));transform-origin:0 0;}',
'.arap-kzoom{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:1002;display:flex;flex-direction:column;background:#fff;border:1px solid #c4c9d1;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.2);overflow:hidden;user-select:none;}',
'.arap-kzoom button{width:32px;height:32px;border:0;margin:0;padding:0;background:#fff;color:#333;font:400 20px/1 sans-serif;cursor:pointer;}',
'.arap-kzoom button+button{border-top:1px solid #e2e8f0;}',
'.arap-kzoom button:hover{background:#f1f5f9;}',
'.arap-lgd{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:4px;vertical-align:-1px;}'
].join('\n');

function injectCss(){
  if(document.getElementById('arap-map-css'))return;
  var s=document.createElement('style');s.id='arap-map-css';s.textContent=CSS;document.head.appendChild(s);
}
// Leaflet은 지도를 처음 쓸 때만 내려받는다(페이지 첫 로딩을 늦추지 않으려고)
function load(){
  if(window.L&&window.L.map)return Promise.resolve();
  if(loading)return loading;
  loading=new Promise(function(res,rej){
    var css=document.createElement('link');css.rel='stylesheet';css.href=LEAFLET_CSS;document.head.appendChild(css);
    var s=document.createElement('script');s.src=LEAFLET_JS;
    s.onload=function(){res();};
    s.onerror=function(){loading=null;rej(new Error('지도 라이브러리를 내려받지 못했습니다 — 인터넷 연결을 확인해 주세요.'));};
    document.head.appendChild(s);
  });
  return loading;
}
// 카카오맵 SDK도 카카오를 처음 고를 때만 내려받는다. 도메인이 등록 안 된 키면 load 콜백이 안 오므로 시간 제한을 둔다.
function loadKakao(key){
  if(window.kakao&&window.kakao.maps&&window.kakao.maps.Map)return Promise.resolve();
  if(kloading)return kloading;
  kloading=new Promise(function(res,rej){
    var t=null,fail=function(msg){clearTimeout(t);kloading=null;rej(new Error(msg));};
    t=setTimeout(function(){fail('카카오맵을 불러오지 못했습니다 — 카카오 개발자 사이트에 이 사이트 주소(도메인)가 등록돼 있는지 확인이 필요합니다.');},12000);
    var s=document.createElement('script');
    s.src=KAKAO_SDK+'?appkey='+encodeURIComponent(key)+'&autoload=false';
    s.onload=function(){
      if(!(window.kakao&&window.kakao.maps&&window.kakao.maps.load))return fail('카카오맵 키가 거부됐습니다 — 키와 등록 도메인을 확인해 주세요.');
      window.kakao.maps.load(function(){clearTimeout(t);res();});
    };
    s.onerror=function(){fail('카카오맵 스크립트를 내려받지 못했습니다 — 인터넷 연결을 확인해 주세요.');};
    document.head.appendChild(s);
  });
  return kloading;
}
function isKakao(v){return v==='kakao'||v==='kakaoSky';}
// 확대 단계 맞바꾸기 — 카카오 레벨 3 ≈ Leaflet 줌 17(한 단계마다 2배)
function toLevel(z){return Math.max(1,Math.min(14,Math.round(20-z)));}
function toZoom(l){return Math.max(6,Math.min(19,20-l));}
// 세밀 확대 — 한 번에 0.25단계(약 1.19배). 카카오는 정수 레벨뿐이라 가까운 레벨 + CSS 배율(0.84~1.41)로 사이를 메운다.
var ZSTEP=0.25,KZ_MIN=6,KZ_MAX=19.5;
function fineZoom(z){return Math.max(KZ_MIN,Math.min(KZ_MAX,Math.round(z/ZSTEP)*ZSTEP));}
function kLevelScale(z){   // 줌 → {카카오 레벨, 배율}. 0.75는 다음 레벨을 줄여서(선명하게), 0.25·0.5는 이 레벨을 키워서
  var fl=Math.floor(z+1e-9),fr=z-fl;if(fr>0.5+1e-9){fl++;fr-=1;}
  return {level:Math.max(1,Math.min(14,20-fl)),scale:Math.pow(2,fr)};
}
// GeoJSON 도형들의 바깥 고리 좌표를 하나씩 넘겨준다([경도,위도])
function eachRing(g,fn){
  if(!g)return;
  if(g.type==='FeatureCollection')g.features.forEach(function(f){eachRing(f,fn);});
  else if(g.type==='Feature')eachRing(g.geometry,fn);
  else if(g.type==='GeometryCollection')g.geometries.forEach(function(x){eachRing(x,fn);});
  else if(g.type==='Polygon')fn(g.coordinates[0]);
  else if(g.type==='MultiPolygon')g.coordinates.forEach(function(p){fn(p[0]);});
}

function el(id){return id?document.getElementById(id):null;}
function esc(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');}

// "서울특별시 중랑구 상봉동 74-6" → "서울특별시 중랑구" (동·읍·면·리·가 앞까지)
function sggOfAddr(addr){
  var out=[],ts=String(addr||'').trim().split(/\s+/);
  for(var i=0;i<ts.length;i++){
    if(/(동|읍|면|리|가)$/.test(ts[i])&&i>0)break;
    if(/^\d/.test(ts[i]))break;
    out.push(ts[i]);
  }
  return out.join(' ');
}
// "자양동 617-33"처럼 시·군·구가 없는 주소는 기준 지역을 앞에 붙인다 — 다른 지역 같은 동 이름에 잘못 찍히는 걸 막으려고
function query(loc,region){
  var s=String(loc||'').trim().replace(/\s+/g,' ');
  if(!s||!region)return s;
  var sido=String(region).split(' ')[0];
  if(sido&&s.indexOf(sido)===0)return s;             // 이미 시·도로 시작
  if(/(시|군|구)$/.test(s.split(' ')[0]))return s;    // 이미 시군구로 시작
  return region+' '+s;
}

// ── 주소 → 좌표 ──
// 브이월드 주소검색 응답의 point(x=경도, y=위도)를 쓴다. 화면을 가리지 않도록 JSONP까지만 시도한다.
var GEO={};   // 질의문 → {x,y,addr,q} | null(못 찾음)
function jsonp(url){
  return new Promise(function(res,rej){
    var cb='arapMapCb'+Math.random().toString(36).slice(2,9);
    var s=document.createElement('script'),done=false;
    var clean=function(){if(s.parentNode)s.parentNode.removeChild(s);try{delete window[cb];}catch(e){window[cb]=undefined;}};
    window[cb]=function(d){done=true;clean();res(d);};
    s.src=url+'&callback='+cb;
    s.onerror=function(){clean();rej(new Error('주소 조회 실패'));};
    document.head.appendChild(s);
    setTimeout(function(){if(!done){clean();rej(new Error('주소 조회 시간 초과'));}},12000);
  });
}
function geocode(q,key){
  if(!q)return Promise.resolve(null);
  if(GEO[q]!==undefined)return Promise.resolve(GEO[q]);
  var url=SEARCH_BASE+'?service=search&request=search&version=2.0&size=5&page=1&query='+
    encodeURIComponent(q)+'&type=address&category=parcel&format=json&errorformat=json&key='+key;
  return fetch(url).then(function(r){return r.json();}).catch(function(){return jsonp(url);}).then(function(d){
    var items=(d&&d.response&&d.response.result&&d.response.result.items)||[],it=items[0],p=it&&it.point;
    var x=p&&parseFloat(p.x),y=p&&parseFloat(p.y);
    // 주소검색 결과의 id가 곧 PNU — 필지 도형을 지번으로 정확히 집을 때 쓴다
    var v=(isFinite(x)&&isFinite(y))?
      {x:x,y:y,addr:(it.address&&(it.address.parcel||it.address.road))||it.title||q,q:q,pnu:it.id||''}:null;
    GEO[q]=v;return v;
  }).catch(function(e){console.error('지오코딩 실패',q,e);return null;});   // 통신 실패는 기억하지 않는다(다음에 다시 시도)
}
// ── 동·지번만 적은 사례가 본건과 다른 시·군·구일 때 (2026-12-05) ──
// 「노고산동 57-13」에 본건 시군구(서대문구)를 붙여 찾으면 실패한다(실제는 마포구). 그럴 때만:
//  ① 호출한 쪽이 아는 시군구(alt — 토건 사례의 c.sgg)를 붙여 찾고 ② 동·지번만으로 찾아 본건과 같은 시·도 후보 중 기준점(ref=본건)에 가장 가까운 곳.
//  다른 시·도 후보만 있으면 하나뿐일 때만 쓴다(전국에 흔한 동 이름이 엉뚱한 곳에 찍히지 않게).
// 돌려주는 값의 q는 원래 질의문(baseQ) 그대로 — 다음에 다시 찾지 않도록. far=true는 「본건 시군구 밖에서 찾음」 표시.
function sidoKey(s){return String(s||'').trim().split(/\s+/)[0].replace(/(특별시|광역시|특별자치시|특별자치도|도)$/,'');}
function geocodeLoose(loc,region,alt,ref,key,baseQ){
  var bare=String(loc||'').trim().replace(/\s+/g,' ');
  if(!bare||!region||query(bare,region)===bare)return Promise.resolve(null);   // 이미 시군구까지 적은 주소면 더 찾지 않는다
  var done=function(v){return v?{x:v.x,y:v.y,addr:v.addr,q:baseQ,pnu:v.pnu,far:true}:null;};
  var altQ=alt&&String(alt).trim()!==String(region).trim()?query(bare,alt):'';
  return (altQ?geocode(altQ,key):Promise.resolve(null)).then(function(v){
    if(v)return done(v);
    var lk='~'+region+'|'+bare;
    if(GEO[lk]!==undefined)return done(GEO[lk]);
    var url=SEARCH_BASE+'?service=search&request=search&version=2.0&size=10&page=1&query='+
      encodeURIComponent(bare)+'&type=address&category=parcel&format=json&errorformat=json&key='+key;
    return fetch(url).then(function(r){return r.json();}).catch(function(){return jsonp(url);}).then(function(d){
      var sido=sidoKey(region);
      var c=((d&&d.response&&d.response.result&&d.response.result.items)||[]).map(function(it){
        var p=it.point,x=p&&parseFloat(p.x),y=p&&parseFloat(p.y);
        return {x:x,y:y,addr:(it.address&&(it.address.parcel||it.address.road))||it.title||bare,pnu:it.id||''};
      }).filter(function(o){return isFinite(o.x)&&isFinite(o.y);});
      var same=c.filter(function(o){return sidoKey(o.addr)===sido;}),pick=null;
      if(same.length){
        pick=same[0];
        if(ref&&same.length>1){var dist=function(o){var dx=(o.x-ref.x)*Math.cos(ref.y*Math.PI/180),dy=o.y-ref.y;return dx*dx+dy*dy;};
          same.forEach(function(o){if(dist(o)<dist(pick))pick=o;});}
      }else if(c.length===1)pick=c[0];
      GEO[lk]=pick;return done(pick);
    }).catch(function(e){console.error('지오코딩(동·지번만) 실패',bare,e);return null;});
  });
}

// ── 필지 경계(연속지적도) ──
// 브이월드 데이터API(2.0)로 LP_PA_CBND_BUBUN 한 필지의 GeoJSON 도형을 받는다.
// PNU를 알면 지번으로 정확히 집고(attrFilter), 모르면(핀을 직접 옮긴 경우) 그 점이 속한 필지를 집는다(geomFilter).
var PARCEL={};   // pnu 또는 좌표 → geometry | null(못 받음)
function parcel(q,key){
  var id=q.pnu||('@'+Number(q.x).toFixed(6)+','+Number(q.y).toFixed(6));
  if(PARCEL[id]!==undefined)return Promise.resolve(PARCEL[id]);
  var url=DATA_BASE+'?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&version=2.0'+
    '&key='+key+'&domain='+encodeURIComponent(location.origin)+
    '&format=json&errorformat=json&size=1&page=1&geometry=true&attribute=false&crs=EPSG:4326'+
    (q.pnu?('&attrFilter=pnu:=:'+encodeURIComponent(q.pnu))
          :('&geomFilter='+encodeURIComponent('POINT('+q.x+' '+q.y+')')));
  return fetch(url).then(function(r){return r.json();}).catch(function(){return jsonp(url);}).then(function(d){
    var fc=d&&d.response&&d.response.result&&d.response.result.featureCollection;
    var f=fc&&fc.features&&fc.features[0],g=f&&f.geometry;
    var ok=g&&g.coordinates&&(g.type==='Polygon'||g.type==='MultiPolygon')?g:null;
    PARCEL[id]=ok;return ok;
  }).catch(function(e){console.error('필지 도형 실패',id,e);PARCEL[id]=null;return null;});
}
// 저장소(localStorage)에 넣기엔 너무 큰 도형은 버린다 — 화면에는 그려도 저장은 안 한다
function geomFits(g){try{return JSON.stringify(g).length<=8000;}catch(e){return false;}}
// 큰 필지(대단지 아파트 등)는 도형이 8000자를 넘어 통째로 버려졌다 → 본건이 점 핀이 돼 이름표를 끌 수 없었음(2026-12-05 돈암동 한신한진).
// 좌표를 소수 6자리(약 0.1m)로 줄이고, 그래도 크면 눈에 안 띄는 꼭짓점부터 솎아(더글러스-포이커) 크기 안에 넣는다. 끝내 안 되면 null.
function slimGeom(g){
  try{
    var seg=function(p,a,b){var dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l:0;
      t=Math.max(0,Math.min(1,t));var x=a[0]+t*dx-p[0],y=a[1]+t*dy-p[1];return Math.sqrt(x*x+y*y);};
    var dp=function(pts,tol){
      if(pts.length<5)return pts;
      var keep=[],st=[[0,pts.length-1]];keep[0]=keep[pts.length-1]=true;
      while(st.length){var r=st.pop(),mx=0,mi=-1;
        for(var i=r[0]+1;i<r[1];i++){var d=seg(pts[i],pts[r[0]],pts[r[1]]);if(d>mx){mx=d;mi=i;}}
        if(mi>=0&&mx>tol){keep[mi]=true;st.push([r[0],mi],[mi,r[1]]);}}
      var out=pts.filter(function(_,i){return keep[i];});
      return out.length>=4?out:pts;   // 고리는 최소 4점(닫힌 삼각형)
    };
    var rnd=function(c){return [Math.round(c[0]*1e6)/1e6,Math.round(c[1]*1e6)/1e6];};
    var polys=(g.type==='Polygon'?[g.coordinates]:g.coordinates).map(function(poly){return poly.map(function(ring){return ring.map(rnd);});});
    var make=function(tol){
      var ps=polys.map(function(poly){return poly.map(function(ring){
        if(!tol)return ring;
        var mid=Math.floor(ring.length/2);   // 닫힌 고리라 처음=끝 — 반으로 갈라 솎는다
        var a=dp(ring.slice(0,mid+1),tol),b=dp(ring.slice(mid),tol);return a.concat(b.slice(1));});});
      return g.type==='Polygon'?{type:'Polygon',coordinates:ps[0]}:{type:'MultiPolygon',coordinates:ps};
    };
    for(var tol=0,k=0;k<14;k++,tol=tol?tol*2:0.000005){var o=make(tol);if(geomFits(o))return o;}
  }catch(e){console.error('필지 도형 줄이기',e);}
  return null;
}
// 두 지점 사이 직선거리(m) — 하버사인
function dist(a,b){
  var R=6371000,rad=Math.PI/180,dy=(b.y-a.y)*rad,dx=(b.x-a.x)*rad,y1=a.y*rad,y2=b.y*rad;
  var h=Math.sin(dy/2)*Math.sin(dy/2)+Math.cos(y1)*Math.cos(y2)*Math.sin(dx/2)*Math.sin(dx/2);
  return Math.round(2*R*Math.asin(Math.min(1,Math.sqrt(h))));
}
function distText(m){return m>=1000?(m/1000).toFixed(2)+'km':m+'m';}

// ── 지도 하나 ──
function create(opt){
  opt=opt||{};
  var getKey=opt.key||function(){return '';};
  var onSave=opt.onSave||function(){};
  var map=null,layers={},markers=[],shapes=[],tileFail=0,wmsWarned=false,items=[];
  var userChose=false;               // 사용자가 바탕지도를 직접 고른 뒤로는 멋대로 OSM으로 바꾸지 않는다
  var kmap=null,kdiv=null,kobjs=[],kinfo=null,kcad=false,kzon=false;   // 카카오맵(고를 때만 만든다)
  var getKakaoKey=function(){return opt.kakaoKey||KAKAO_KEY;};
  var kz=null,ks=1,kguard=false,kdragOff=false,kzbox=null,kwheel=0,kpan=null;   // 카카오 세밀 확대: 줌값·CSS 배율·내부 변경 표시·끌기 잠금
  var hidden={};   // 분류(kind) → true면 지도에서 감춘다. 항목·좌표는 그대로 두고 그리기만 건너뛴다.
  // 항목 하나만 감추기(2026-12-14 사용자: 「본건 1~4번만 보고 싶을 때」) — 목록 항목에 off:true를 주면 그 항목만 건너뛴다(분류 체크와 따로)
  function isHid(it){return !!(it&&(hidden[it.kind]||it.off));}

  function status(msg,err){
    var e=el(opt.status);if(!e)return;
    e.className=(opt.statusClass||'status')+(err?' err':'');e.textContent=msg;
  }
  function vworldTile(kind){
    return L.tileLayer('https://api.vworld.kr/req/wmts/1.0.0/'+getKey()+'/'+kind+'/{z}/{y}/{x}.'+(kind==='Satellite'?'jpeg':'png'),
      {minZoom:6,maxZoom:19,attribution:'&copy; 국토교통부 브이월드'});
  }
  function osmTile(){
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {minZoom:6,maxZoom:19,attribution:'&copy; OpenStreetMap'});
  }
  function vworldWms(layer,opacity){
    return L.tileLayer.wms('https://api.vworld.kr/req/wms?',
      {layers:layer,styles:layer,format:'image/png',transparent:true,version:'1.3.0',
       key:getKey(),domain:location.origin,maxZoom:19,opacity:opacity});
  }
  // 브이월드 타일이 여러 장 연달아 실패하면 바탕지도를 OSM으로 바꾼다(핀은 그대로 보이게).
  // 단, 사용자가 직접 고른 바탕지도는 바꾸지 않고 알리기만 한다 — 골라도 자꾸 OSM으로 되돌아가던 문제.
  function onTileError(){
    if(++tileFail!==8)return;
    var sel=el(opt.baseSel);
    if(!sel||sel.value==='osm')return;
    if(userChose){
      status('브이월드 바탕지도를 불러오지 못했습니다 — 브이월드 키에 이 사이트 주소와 2D지도 사용이 등록돼 있는지 확인이 필요합니다. 「카카오맵」을 고르면 바로 볼 수 있습니다.',true);
      return;
    }
    sel.value='osm';applyBase();
    status('브이월드 바탕지도를 불러오지 못해 OSM 지도로 바꿨습니다(핀 위치는 그대로). 지적선도 안 보이면 브이월드 키에 이 주소가 등록돼 있는지 확인이 필요합니다.',true);
  }
  // 도면(WMS)이 막히면 조용히 안 그려지기만 하므로 한 번 알려 준다
  function onWmsError(name){
    return function(){
      if(wmsWarned)return;
      if((this._arapFail=(this._arapFail||0)+1)<6)return;
      wmsWarned=true;
      status(name+' 도면을 불러오지 못했습니다 — 브이월드 키에 이 주소와 2D지도(WMS) 사용이 등록돼 있는지 확인이 필요합니다. 핀 위치는 그대로입니다. 「카카오맵」을 고르면 지적편집도로 볼 수 있습니다.',true);
    };
  }
  function baseVal(){var sel=el(opt.baseSel);return (sel&&sel.value)||'Base';}
  function kakaoOn(){return !!(kmap&&kdiv&&kdiv.style.display!=='none'&&isKakao(baseVal()));}
  // 화면의 선택 상자에서 고른 것 — 사용자 선택으로 기억한다
  function setBase(){userChose=true;applyBase();}
  function applyBase(){
    if(!map)return;
    var v=baseVal();
    if(layers.base){map.removeLayer(layers.base);layers.base=null;}
    tileFail=0;
    if(isKakao(v)){showKakao(v);toggleOverlay();return;}
    hideKakao();
    layers.base=(v==='osm')?osmTile():vworldTile(v);
    layers.base.on('tileerror',onTileError);
    layers.base.addTo(map);layers.base.bringToBack();
    toggleOverlay();
  }

  // ── 카카오맵 ──
  // Leaflet 지도 위에 카카오 지도를 한 장 덮어 쓴다. 필지 테두리·화살표 이름표·설명창은 카카오 쪽에 따로 그린다
  // (카카오는 자체 좌표계라 브이월드 도면·Leaflet 도형을 그 위에 겹칠 수 없다). 지적선은 카카오 「지적편집도」.
  function showKakao(v){
    if(!kdiv){
      kdiv=document.createElement('div');
      kdiv.className='arap-kmap';
      kdiv.style.cssText='position:absolute;left:0;top:0;right:0;bottom:0;z-index:1001;background:#eef1f5;';
      map.getContainer().appendChild(kdiv);
      L.DomEvent.disableClickPropagation(kdiv);L.DomEvent.disableScrollPropagation(kdiv);
    }
    kdiv.style.display='block';
    status('카카오맵 불러오는 중…');
    return loadKakao(getKakaoKey()).then(function(){
      if(!isKakao(baseVal()))return;            // 기다리는 사이 다른 지도로 바꿨다
      var K=window.kakao.maps,c=map.getCenter(),ll=new K.LatLng(c.lat,c.lng);
      if(!kmap){
        kmap=new K.Map(kdiv,{center:ll,level:toLevel(map.getZoom())});
        // 카카오 기본 +/− 대신 세밀 확대 단추(kZoomBox). 카카오가 스스로 레벨을 바꾸면(두 번 누르기·손가락) 배율을 1로 맞춘다
        K.event.addListener(kmap,'zoom_changed',function(){
          if(kguard)return;
          if(ks!==1)kScale(1);
          kz=20-kmap.getLevel();kdraw();   // 확대하면 이름표를 필지 바깥으로 다시 민다
        });
        kBindInput();
      }else{
        kmap.relayout();kmap.setCenter(ll);
      }
      kZoomBox(true);
      kmap.setMapTypeId(v==='kakaoSky'?K.MapTypeId.HYBRID:K.MapTypeId.ROADMAP);
      kcad=null;kOverlay();kZoomTo(map.getZoom());
      status('✅ 카카오맵'+(v==='kakaoSky'?' 스카이뷰':'')+'로 표시 중 — 이름표는 끌어서 옮길 수 있습니다.');
    }).catch(function(e){
      console.error('카카오맵',e);
      hideKakao();
      var sel=el(opt.baseSel);if(sel)sel.value='Base';
      userChose=false;applyBase();                // 브이월드로 돌아가고, 그것도 안 되면 OSM으로
      status(e.message+' 브이월드 지도로 바꿨습니다.',true);
    });
  }
  function hideKakao(){
    if(!kdiv||kdiv.style.display==='none')return;
    if(kmap){var c=kmap.getCenter();map.setView([c.getLat(),c.getLng()],Math.min(19,kz!=null?kz:toZoom(kmap.getLevel())),{animate:false});}
    kdiv.style.display='none';kZoomBox(false);
    if(kinfo)kinfo.close();
  }
  // ── 카카오 세밀 확대 ──
  // 덮개(kdiv)를 1/배율 크기로 만들고 scale(배율)로 늘려 원래 칸을 채운다 → 정수 레벨 사이 단계가 생긴다.
  // 이름표는 --kzs(=1/배율)로 되줄여 화면 크기 그대로, 위치 계산(kdraw px)은 화면 픽셀(내부 좌표×배율)로 한다.
  function kScale(s){
    ks=s;
    kdiv.style.width=kdiv.style.height=(100/s)+'%';
    kdiv.style.transformOrigin='0 0';kdiv.style.transform=s===1?'':'scale('+s+')';
    kdiv.style.setProperty('--kzs',String(1/s));
    var c=kmap.getCenter(),g=kguard;kguard=true;try{kmap.relayout();kmap.setCenter(c);}finally{kguard=g;}
    kmap.setDraggable(s===1&&!kdragOff);   // 배율이 1이 아니면 카카오 끌기는 끄고 kPan이 화면 픽셀대로 옮긴다
  }
  function kCanProject(){var K=window.kakao.maps;return !!(K.Point&&kmap.getProjection().coordsFromContainerPoint);}
  // z = 줌(Leaflet 단위, 0.25 간격). cx·cy(화면 좌표)를 주면 그 점이 제자리에 남게(휠 확대)
  function kZoomTo(z,cx,cy){
    if(!kmap)return;
    var K=window.kakao.maps,ls=kLevelScale(z=fineZoom(z)),box=map.getContainer().getBoundingClientRect(),anchor=null;
    if(cx!=null&&kCanProject())anchor=kmap.getProjection().coordsFromContainerPoint(new K.Point((cx-box.left)/ks,(cy-box.top)/ks));
    var c=kmap.getCenter();
    kz=z;
    kguard=true;
    try{
      if(ls.scale!==ks)kScale(ls.scale);
      kmap.setLevel(ls.level);kmap.setCenter(c);
      if(anchor){
        var pr=kmap.getProjection(),np=pr.containerPointFromCoords(anchor),cp=pr.containerPointFromCoords(c);
        kmap.setCenter(pr.coordsFromContainerPoint(new K.Point(cp.x+np.x-(cx-box.left)/ks,cp.y+np.y-(cy-box.top)/ks)));
      }
    }finally{kguard=false;}
    kdraw();
  }
  function kLock(on){kdragOff=on;if(kmap)kmap.setDraggable(!on&&ks===1);}
  // 세밀 확대 단추(+/−) — 카카오 덮개 바깥(지도 칸)에 붙여 배율의 영향을 안 받게 한다
  function kZoomBox(show){
    if(!kzbox){
      if(!show)return;
      kzbox=document.createElement('div');kzbox.className='arap-kzoom';
      kzbox.innerHTML='<button type="button" data-kz="1" title="확대 (한 번에 약 1.2배)">+</button><button type="button" data-kz="-1" title="축소 (한 번에 약 1.2배)">−</button>';
      kzbox.addEventListener('click',function(e){
        var b=e.target.closest&&e.target.closest('[data-kz]');if(!b||!kmap)return;
        e.preventDefault();kZoomTo((kz!=null?kz:20-kmap.getLevel())+ZSTEP*(+b.getAttribute('data-kz')));
      });
      L.DomEvent.disableClickPropagation(kzbox);L.DomEvent.disableScrollPropagation(kzbox);
      map.getContainer().appendChild(kzbox);
    }
    kzbox.style.display=show?'flex':'none';
  }
  // 휠(한 칸 = 0.25단계, 커서 아래 지점 고정)과 배율 상태의 지도 끌기
  function kBindInput(){
    kdiv.addEventListener('wheel',function(e){
      if(!kakaoOn())return;
      e.preventDefault();e.stopPropagation();   // 카카오 자체 휠 확대(정수 레벨)는 막는다
      var d=e.deltaY*(e.deltaMode===1?40:e.deltaMode===2?400:1);
      if(kwheel&&(kwheel>0)!==(d>0))kwheel=0;
      kwheel+=d;
      if(Math.abs(kwheel)<50)return;           // 마우스 한 칸(≈100)은 한 단계, 터치패드는 50씩 모아서
      var dir=kwheel<0?1:-1;kwheel=0;
      kZoomTo((kz!=null?kz:20-kmap.getLevel())+dir*ZSTEP,e.clientX,e.clientY);
    },{capture:true,passive:false});
    var moved=false;
    function down(e){
      if(ks===1||kdragOff||!kakaoOn()||!kCanProject())return;
      if(e.type==='mousedown'&&e.button!==0)return;
      if(e.touches&&e.touches.length>1)return;
      if(e.target&&e.target.closest&&e.target.closest('.lab,.lgrip,[data-lx]'))return;   // 이름표 끌기·크기·✕는 그쪽에서
      var p=evPt(e);if(!p)return;
      kpan=p;moved=false;
      document.addEventListener('mousemove',move,true);document.addEventListener('mouseup',up,true);
      document.addEventListener('touchmove',move,{passive:false,capture:true});document.addEventListener('touchend',up,true);
      if(e.type==='mousedown')e.preventDefault();
    }
    function move(e){
      var p=evPt(e);if(!p||!kpan)return;
      var K=window.kakao.maps,pr=kmap.getProjection(),cp=pr.containerPointFromCoords(kmap.getCenter());
      var dx=(p.x-kpan.x)/ks,dy=(p.y-kpan.y)/ks;kpan=p;
      if(dx||dy){moved=true;kmap.setCenter(pr.coordsFromContainerPoint(new K.Point(cp.x-dx,cp.y-dy)));}
      e.preventDefault();
    }
    function up(){
      document.removeEventListener('mousemove',move,true);document.removeEventListener('mouseup',up,true);
      document.removeEventListener('touchmove',move,{capture:true});document.removeEventListener('touchend',up,true);
      kpan=null;
    }
    kdiv.addEventListener('mousedown',down,true);
    kdiv.addEventListener('touchstart',down,{passive:true,capture:true});
    // 끌고 난 직후의 클릭은 필지 설명창을 띄우지 않는다
    kdiv.addEventListener('click',function(e){if(moved){moved=false;e.stopPropagation();e.preventDefault();}},true);
  }

  // 카카오맵 겹자(2026-12-09 사용자: 「지적선 체크하면 용도지역이 나오고 용도지역 체크하면 아무 변화 없음」)
  //  지적선 → 브이월드 지적도(lp_pa_cbnd_bubun) WMS를 카카오 좌표계(EPSG:5181) 그대로 카카오 타일 칸마다 받아 얹는다(선만).
  //  용도지역 → 카카오 지적편집도(USE_DISTRICT, 용도지역 색).  전에는 지적선이 지적편집도였고 용도지역은 카카오에서 안 됐다.
  // 카카오 타일: 원점 (-30000,-60000) EPSG:5181, 레벨 z의 1픽셀 = 2^(z-3) m, y는 아래에서 위로.
  function kCadTileset(){
    var K=window.kakao.maps;if(K.MapTypeId.ARAP_CAD!=null)return K.MapTypeId.ARAP_CAD;if(!K.Tileset||!K.Tileset.add)return null;
    K.Tileset.add('ARAP_CAD',new K.Tileset({width:256,height:256,getTile:function(x,y,z){
      var img=document.createElement('img');img.alt='';img.style.cssText='width:256px;height:256px;opacity:.9;pointer-events:none;';
      if(z>6)return img;   // 너무 멀리서는 필지선이 안 그려진다(빈 칸)
      var T=256*Math.pow(2,z-3),x0=-30000+x*T,y0=-60000+y*T;
      img.onerror=function(){img.style.visibility='hidden';};
      img.src='https://api.vworld.kr/req/wms?service=WMS&request=GetMap&version=1.3.0&layers=lp_pa_cbnd_bubun&styles=lp_pa_cbnd_bubun'+
        '&format=image/png&transparent=true&width=256&height=256&crs=EPSG:5181&bbox='+[x0,y0,x0+T,y0+T].join(',')+
        '&key='+encodeURIComponent(getKey())+'&domain='+encodeURIComponent(location.origin);
      return img;}}));
    return K.MapTypeId.ARAP_CAD;
  }
  function kOverlay(){
    if(!kmap)return;
    var K=window.kakao.maps,cb=el(opt.cadastre),zb=el(opt.zoning),con=!!(cb&&cb.checked),zon=!!(zb&&zb.checked);
    if(kcad===null){[K.MapTypeId.USE_DISTRICT,K.MapTypeId.ARAP_CAD].forEach(function(t){if(t!=null)try{kmap.removeOverlayMapTypeId(t);}catch(e){}});kcad=false;kzon=false;}
    var zch=zon!==kzon;
    if(zch){if(zon)kmap.addOverlayMapTypeId(K.MapTypeId.USE_DISTRICT);else kmap.removeOverlayMapTypeId(K.MapTypeId.USE_DISTRICT);kzon=zon;}
    if(con!==kcad){var id=kCadTileset();if(id==null){kcad=con;return;}
      // 지적선은 용도지역 색 위에 오도록 마지막에 얹는다
      if(con){if(kzon){kmap.removeOverlayMapTypeId(K.MapTypeId.USE_DISTRICT);kmap.addOverlayMapTypeId(K.MapTypeId.USE_DISTRICT);}kmap.addOverlayMapTypeId(id);}
      else kmap.removeOverlayMapTypeId(id);
      kcad=con;}
    else if(con&&zon&&zch&&K.MapTypeId.ARAP_CAD!=null){var id2=kCadTileset();kmap.removeOverlayMapTypeId(id2);kmap.addOverlayMapTypeId(id2);}
  }
  function toggleOverlay(){
    if(!map)return;
    var kon=isKakao(baseVal());
    if(kon)kOverlay();
    [[opt.cadastre,'cad','lp_pa_cbnd_bubun',0.9,'지적선'],[opt.zoning,'zon','lt_c_uq111',0.35,'용도지역']].forEach(function(t){
      if(!t[0])return;
      var box=el(t[0]),on=!!(box&&box.checked)&&!kon;   // 카카오맵일 때는 브이월드 도면을 받지 않는다(가려져 안 보임)
      if(on&&!layers[t[1]]){
        layers[t[1]]=vworldWms(t[2],t[3]);
        layers[t[1]].on('tileerror',onWmsError(t[4]));
        layers[t[1]].addTo(map);
      }else if(!on&&layers[t[1]]){map.removeLayer(layers[t[1]]);layers[t[1]]=null;}
    });
  }

  // ── 분류(kind)별 보이기/숨기기 ──
  // 준 분류만 바꾸고(예 {'평가사례':false}) 나머지는 그대로 둔다. 항목·좌표·이름표 위치는 그대로라
  // 다시 켜면 있던 자리에 그대로 돌아온다. 기본은 화면 위치 유지 — refit=true면 보이는 것에 맞춰 다시 맞춘다.
  function setVisible(m,refit){
    if(m)Object.keys(m).forEach(function(k){if(m[k])delete hidden[k];else hidden[k]=true;});
    if(map&&window.L)draw(!refit);
    return hidden;
  }
  function subjectLL(){
    for(var i=0;i<items.length;i++){
      var it=items[i];
      if(it.kind==='본건'&&it.xy&&isFinite(it.xy.x))return it.xy;
    }
    return null;
  }
  function popup(it){
    var s='<b>'+esc(it.label)+'</b> <span style="color:#626b78">'+esc(it.kind)+'</span><br>'+esc(it.xy.addr||it.loc);
    if(it.info)s+='<br><span style="color:#334155">'+esc(it.info)+'</span>';
    var base=subjectLL();
    if(base&&it.kind!=='본건'&&base!==it.xy)s+='<br><span style="color:#475569">본건에서 직선 '+distText(dist(base,it.xy))+'</span>';
    if(it.xy.manual)s+='<br><span style="color:#b45309">직접 옮긴 위치</span>';
    return s;
  }
  // 이름표를 빼낼 방향(단위벡터). 가까운 필지끼리 이름표가 겹치지 않게 차례로 돌려 쓴다.
  var DIRS=[[0.78,-0.63],[-0.78,-0.63],[0.78,0.63],[-0.78,0.63],[0,-1],[0,1],[1,0],[-1,0]];
  // 이름표를 필지 **바깥**에 놓는다. 확대하면 필지가 화면에서 커지므로 그만큼 더 밀어낸다 —
  // 고정 거리로 두면 확대했을 때 이름표가 필지 안에 파묻혀 화살표가 뜻을 잃는다.
  // 평가사가 직접 끌어다 놓은 이름표는 그 자리를 그대로 지킨다(자동 배치보다 우선).
  // hw·hh = 필지 묶음의 화면상 반폭·반높이(px). 없으면(점 핀) 기본 거리.
  function offsetFor(it,n,hw,hh){
    var man=it.xy&&it.xy.labOff;
    if(man&&isFinite(man[0])&&isFinite(man[1]))return [man[0],man[1]];
    var d=DIRS[n%DIRS.length],away=46;
    if(isFinite(hw)&&isFinite(hh)){
      var tx=Math.abs(d[0])>0.01?hw/Math.abs(d[0]):Infinity;
      var ty=Math.abs(d[1])>0.01?hh/Math.abs(d[1]):Infinity;
      away=Math.min(tx,ty)+30;           // 필지 테두리에서 30px 떨어뜨린다
    }
    away=it.labelGroup?Math.max(44,away):Math.max(44,Math.min(away,150));  // 너무 붙지도, 화면 밖으로 날아가지도 않게
    if(it.lines&&it.lines.length)away+=14+it.lines.length*8;              // 말풍선은 크니 그만큼 더 뺀다
    return [Math.round(d[0]*away),Math.round(d[1]*away)];
  }
  function labelOffset(it,n,poly){
    if(poly&&map){
      var pb=poly.getBounds();
      if(pb.isValid()){
        var nw=map.latLngToLayerPoint(pb.getNorthWest()),se=map.latLngToLayerPoint(pb.getSouthEast());
        return offsetFor(it,n,Math.abs(se.x-nw.x)/2,Math.abs(se.y-nw.y)/2);
      }
    }
    return offsetFor(it,n);
  }
  // 경계 중 이름표에 가장 가까운 점(화살촉 위치). px(위도,경도)→화면 점, origin=필지 중심의 화면 점.
  function tipFor(geo,px,origin,dx,dy){
    var best=null,dist2=Infinity;
    eachRing(geo,function(coords){
      for(var i=0;i<coords.length-1;i++){
        var a=px(coords[i][1],coords[i][0]),b=px(coords[i+1][1],coords[i+1][0]);
        var ax=a.x-origin.x,ay=a.y-origin.y,vx=b.x-a.x,vy=b.y-a.y;
        var den=vx*vx+vy*vy,t=den?Math.max(0,Math.min(1,((dx-ax)*vx+(dy-ay)*vy)/den)):0;
        var x=ax+t*vx,y=ay+t*vy,d=(dx-x)*(dx-x)+(dy-y)*(dy-y);
        if(d<dist2){dist2=d;best=[x,y];}
      }
    });
    return best;
  }
  // 선택한 필지 묶음의 실제 경계 중 이름표에 가장 가까운 점(화살촉 위치).
  function boundaryTip(it,poly,dx,dy){
    if(!it.boundaryLeader||!poly||!map)return null;
    return tipFor(poly.toGeoJSON(),function(la,ln){return map.latLngToLayerPoint([la,ln]);},
      map.latLngToLayerPoint(poly.getBounds().getCenter()),dx,dy);
  }
  // ── 직접 옮긴 화살촉(2026-12-08 사용자 「말풍선 말고 화살표 대가리도 옮기게 — 본건3 표시가 잘못 갔어」) ──
  // 화살촉은 원래 필지 중심(묶음·관련지번이면 가까운 경계)을 가리키는데, 굽은 필지는 중심이 남의 땅에 떨어진다.
  // 끌어다 놓은 자리는 _xy.tipLL=[위도,경도] — 땅 위 한 점이라 확대·축소해도 같은 곳. 화살촉을 두 번 누르면 제자리.
  var TIP_TIP='끌어서 화살촉(가리키는 곳)을 옮깁니다. 두 번 누르면 제자리로.';
  function manTip(it){var t=it&&it.xy&&it.xy.tipLL;return (t&&isFinite(t[0])&&isFinite(t[1]))?t:null;}
  function r7(v){return Math.round(v*1e7)/1e7;}
  // Leaflet: 마커 자리(필지 묶음 중심) 기준 화면 오프셋 ↔ 위·경도
  function llOrigin(poly){return map.latLngToLayerPoint(poly.getBounds().getCenter()).round();}
  function llTip(it,poly){
    var t=manTip(it);if(!t||!poly||!map)return null;
    var o=llOrigin(poly),p=map.latLngToLayerPoint(t);
    return [Math.round((p.x-o.x)*10)/10,Math.round((p.y-o.y)*10)/10];
  }
  function llFromOff(poly,ox,oy){
    var o=llOrigin(poly),ll=map.layerPointToLatLng(L.point(o.x+ox,o.y+oy));
    return [ll.lat,ll.lng];
  }
  // 이름표 → 필지로 향하는 화살표. 아이콘 원점(필지 중심)이 SVG 한가운데에 오게 놓는다.
  // grab = 화살촉을 끌 수 있는 이름표(필지)면 화살촉 위에 투명 손잡이(.tiph)를 얹는다
  function leader(dx,dy,color,tip,grab){
    var W=420,H=420,cx=W/2,cy=H/2;
    var ex=tip?tip[0]:0,ey=tip?tip[1]:0;
    var len=Math.sqrt((ex-dx)*(ex-dx)+(ey-dy)*(ey-dy))||1,ux=(ex-dx)/len,uy=(ey-dy)/len;   // 이름표 → 필지 방향
    var tx=cx+ex+(tip?0:ux*2),ty=cy+ey+(tip?0:uy*2);                                  // 화살촉 끝(필지 쪽)
    var bx=tx-ux*11,by=ty-uy*11;                                // 화살촉 밑변 중심
    var px=-uy*5,py=ux*5;
    return '<svg class="ldr" width="'+W+'" height="'+H+'" style="left:'+(-cx)+'px;top:'+(-cy)+'px">'+
      '<line x1="'+(cx+dx)+'" y1="'+(cy+dy)+'" x2="'+bx+'" y2="'+by+'" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'+
      '<line x1="'+(cx+dx)+'" y1="'+(cy+dy)+'" x2="'+bx+'" y2="'+by+'" stroke="'+color+'" stroke-width="2" stroke-linecap="round"/>'+
      '<polygon points="'+[tx+','+ty,(bx+px)+','+(by+py),(bx-px)+','+(by-py)].join(' ')+
      '" fill="'+color+'" stroke="#fff" stroke-width="1"/>'+
      (grab?'<circle class="tiph" cx="'+tx+'" cy="'+ty+'" r="10"><title>'+TIP_TIP+'</title></circle>':'')+'</svg>';
  }
  // 이름표 속 — lines가 있으면 말풍선. ✕(data-lx)는 지도 상자에 건 위임 처리기가 받는다(끌기·설명창보다 먼저)
  var lxReg={},lxN=0;
  function labClass(it){return 'lab'+(it.lines?' bub':'')+(it.num?' num':'');}
  function labBorder(it){var sc=it.xy&&+it.xy.labScale;return (it.lines?'border-color:'+it.color+';':'')+(it.num?'background:'+it.color+';':'')+(sc&&sc!==1?'--ls:'+sc+';':'');}   // 말풍선 테두리 = 사례 색, --ls = 사용자가 정한 크기 배율
  function labInner(it){
    var x='';
    if(it.onCloseLabel){if(!it._lx)it._lx=++lxN;lxReg[it._lx]=it;x='<span class="lx'+(it.lines?'':' lxp')+'" data-lx="'+it._lx+'" title="'+esc(it.closeTitle||'이 말풍선 끄기')+'">✕</span>';}
    if(!it.lines)return x?'<b class="lt">'+esc(it.label)+'</b>'+x:esc(it.label);   // 한 줄 이름표도 ✕(onCloseLabel이 있을 때만)
    return x+'<b>'+esc(it.label)+'</b>'+it.lines.map(function(l){return '<span class="ln">'+esc(l)+'</span>';}).join('');
  }
  function onLx(e){
    var t=e.target&&e.target.closest&&e.target.closest('[data-lx]');if(!t)return;
    e.preventDefault();e.stopPropagation();
    if(e.type!=='click')return;   // 누르는 순간(끌기 시작)은 막기만 하고 실제 끄기는 click 한 번에
    var it=lxReg[t.getAttribute('data-lx')];if(it&&it.onCloseLabel)it.onCloseLabel(it);
  }
  function dotHtml(it){
    return '<div class="mkr'+(it.pick?' pick':'')+'"><div class="dot" style="background:'+it.color+'"></div>'+
           (it.labelHidden?'':'<div class="'+labClass(it)+'" style="'+labBorder(it)+'">'+labInner(it)+'</div>')+'</div>';
  }
  function dotIcon(it){
    return L.divIcon({className:'',iconSize:[0,0],iconAnchor:[0,0],html:dotHtml(it)});
  }
  var LAB_TIP='끌어서 이름표만 옮깁니다(필지와 화살촉은 그대로). 두 번 누르면 제자리로.';
  function parcelHtml(it,dx,dy,tip){
    if(it.labelHidden)return '<div class="mkr par"></div>';
    return '<div class="mkr par'+(it.pick?' pick':'')+'" style="color:'+it.color+'">'+leader(dx,dy,it.color,tip,true)+
           '<div class="'+labClass(it)+'" title="'+esc((it.boundaryLeader?'끌어서 이름표를 옮깁니다(화살촉은 필지 경계). 두 번 누르면 제자리로.':LAB_TIP)+' 화살촉도 끌어서 옮길 수 있습니다.')+'" style="'+labBorder(it)+'left:'+dx+'px;top:'+dy+'px">'+labInner(it)+'</div></div>';
  }
  function parcelIcon(it,n,poly){
    var o=labelOffset(it,n,poly),dx=o[0],dy=o[1];
    return L.divIcon({className:'',iconSize:[0,0],iconAnchor:[0,0],html:parcelHtml(it,dx,dy,llTip(it,poly)||boundaryTip(it,poly,dx,dy))});
  }
  // 점 핀 + 끌 수 있는 이름표·화살표(it.leaderLabel, 2026-11-24 집건 사례·전례) — 필지 이름표와 같은
  // offsetFor·leader·dragLabel·labOff 저장을 그대로 쓴다. 점 크기는 확대와 무관하므로 거리는 고정.
  // 방향은 본건 이름표(DIRS[0] 오른쪽 위)와 겹치지 않게 왼쪽 위부터, 말풍선이 점을 덮는 좌·우 정방향은 뺀다.
  var DOT_DIRS=[1,2,3,4,5,0];
  var DOT_TIP='끌어서 말풍선만 옮깁니다(점과 화살촉은 그대로). 두 번 누르면 제자리로.';
  function dotBase(it,k){
    var man=it.xy&&it.xy.labOff;
    if(man&&isFinite(man[0])&&isFinite(man[1]))return [man[0],man[1]];
    var d=DIRS[DOT_DIRS[k%DOT_DIRS.length]],away=70+(it.lines&&it.lines.length?14+it.lines.length*8:0);   // 말풍선 가장자리 ~ 점 사이에 화살표가 보이게
    return [Math.round(d[0]*away),Math.round(d[1]*away)];
  }
  function dotTip(it,dx,dy){   // 화살촉 = 점 가장자리(점 반지름 + 흰 테두리)
    var len=Math.sqrt(dx*dx+dy*dy)||1,r=it.pick?16:11;
    return [Math.round(dx/len*r*10)/10,Math.round(dy/len*r*10)/10];
  }
  function dotLeaderHtml(it,dx,dy){
    if(it.labelHidden)return dotHtml(it);
    return '<div class="mkr par dl'+(it.pick?' pick':'')+'" style="color:'+it.color+'">'+leader(dx,dy,it.color,dotTip(it,dx,dy))+
           '<div class="dot" style="background:'+it.color+'"></div>'+
           '<div class="'+labClass(it)+'" title="'+esc(DOT_TIP)+'" style="'+labBorder(it)+'left:'+dx+'px;top:'+dy+'px">'+labInner(it)+'</div></div>';
  }
  function dotLeaderIcon(it,k){
    var o=dotBase(it,k);
    return L.divIcon({className:'',iconSize:[0,0],iconAnchor:[0,0],html:dotLeaderHtml(it,o[0],o[1])});
  }
  // Leaflet 점 핀 — 점(마커)을 끌면 위치 고침(종전대로), 이름표를 끌면 이름표만 옮긴다
  function bindDotDrag(m,it,k){
    var root=m.getElement();if(!root)return;
    dragLabel(root,it,{
      base:function(){return dotBase(it,k);},
      tip:function(dx,dy){return dotTip(it,dx,dy);},
      lock:function(on){
        if(m.dragging){if(on)m.dragging.disable();else m.dragging.enable();}
        if(map.dragging){if(on)map.dragging.disable();else map.dragging.enable();}
      },
      click:function(){m.openPopup();},
      reset:function(){m.closePopup();m.setIcon(dotLeaderIcon(it,k));bindDotDrag(m,it,k);}
    });
  }

  // 확대·축소하면 필지의 화면 크기가 달라지므로 이름표를 다시 밀어낸다(직접 옮긴 것은 그대로)
  var labeled=[];   // [{marker, it, n, poly}]
  function relabel(){
    labeled.forEach(function(r){r.marker.setIcon(parcelIcon(r.it,r.n,r.poly));bindLabelDrag(r);});
  }

  // ── 이름표 끌기 ──
  // 마커는 필지 중심에 못 박아 두고(=화살촉 고정), 끌면 이름표의 **화면 픽셀 오프셋**만 바꾼다.
  // 그래서 이름표와 화살표 꼬리만 따라 움직이고 필지·화살촉은 제자리에 있는다.
  // 옮긴 자리는 `_xy.labOff`에 저장돼 새로고침해도 유지된다. 다른 필지 위에 놓아도 그 필지를 고르지 않는다.
  function evPt(e){
    var t=(e.touches&&e.touches[0])||(e.changedTouches&&e.changedTouches[0])||e;
    return (t&&isFinite(t.clientX))?{x:t.clientX,y:t.clientY}:null;
  }
  function bindLabelDrag(r){
    var root=r.marker.getElement();if(!root)return;
    dragLabel(root,r.it,{
      base:function(){return labelOffset(r.it,r.n,r.poly);},
      tip:function(dx,dy){return llTip(r.it,r.poly)||boundaryTip(r.it,r.poly,dx,dy);},
      toLL:function(ox,oy){return llFromOff(r.poly,ox,oy);},   // 화살촉 끌기(필지 이름표만)
      lock:function(on){if(map.dragging){if(on)map.dragging.disable();else map.dragging.enable();}},
      click:function(){r.marker.openPopup();},
      reset:function(){r.marker.closePopup();r.marker.setIcon(parcelIcon(r.it,r.n,r.poly));bindLabelDrag(r);}
    });
  }
  // 화살촉 끌기(2026-12-08) — 화살촉 위 투명 원(.tiph)을 끌면 이름표는 그대로, 화살표 끝만 따라온다.
  // SVG는 그릴 때마다 통째로 바뀌므로 손잡이 대신 .mkr에 위임해 받는다. 끌지 않고 누르면 설명창(이름표와 같게).
  function dragTip(wrap,box,it,h){
    var ts=null,tb=[0,0],cur=null,tm=false;
    function isTip(e){return !!(e.target&&e.target.closest&&e.target.closest('.tiph'));}
    function lab(){return [parseInt(box.style.left,10)||0,parseInt(box.style.top,10)||0];}
    function draw(t,on){
      var l=lab(),svg=wrap.querySelector('svg.ldr');
      if(svg)svg.outerHTML=leader(l[0],l[1],it.color,t,true);
      var c=wrap.querySelector('svg.ldr .tiph');if(c&&on)c.classList.add('on');
    }
    function tMove(e){
      var p=evPt(e);if(!p||!ts)return;
      tm=true;cur=[Math.round(tb[0]+p.x-ts.x),Math.round(tb[1]+p.y-ts.y)];
      draw(cur,true);e.preventDefault();
    }
    function tUp(){
      document.removeEventListener('mousemove',tMove,true);document.removeEventListener('mouseup',tUp,true);
      document.removeEventListener('touchmove',tMove,{capture:true});document.removeEventListener('touchend',tUp,true);
      h.lock(false);
      if(tm&&cur&&it.xy){
        var ll=h.toLL(cur[0],cur[1]);
        if(ll&&isFinite(ll[0])&&isFinite(ll[1])){
          it.xy.tipLL=[r7(ll[0]),r7(ll[1])];onSave();
          var l=lab();draw(h.tip(l[0],l[1]),false);
          status('🎯 '+it.label+' 화살촉을 옮겼습니다(저장됨). 화살촉을 두 번 누르면 원래 자리로.');
        }
      }else if(ts){
        h.click();   // 다시 그리지 않는다 — 손잡이가 바뀌면 두 번 누르기(dblclick)가 안 잡힌다
      }
      ts=null;
    }
    function tDown(e){
      if(!isTip(e))return;
      var p=evPt(e);if(!p)return;
      var l=lab();ts=p;tm=false;cur=null;tb=h.tip(l[0],l[1])||[0,0];
      h.lock(true);
      document.addEventListener('mousemove',tMove,true);document.addEventListener('mouseup',tUp,true);
      document.addEventListener('touchmove',tMove,{passive:false,capture:true});document.addEventListener('touchend',tUp,true);
      e.preventDefault();e.stopPropagation();
    }
    wrap.addEventListener('mousedown',tDown);
    wrap.addEventListener('touchstart',tDown,{passive:false});
    wrap.addEventListener('click',function(e){if(isTip(e))e.stopPropagation();});
    wrap.addEventListener('dblclick',function(e){
      if(!isTip(e))return;
      e.preventDefault();e.stopPropagation();
      if(it.xy)delete it.xy.tipLL;
      onSave();h.reset();
      status('🎯 '+it.label+' 화살촉을 원래 자리로 되돌렸습니다.');
    });
  }
  // 이름표 크기 조절(2026-11-13): 손잡이를 끌면 가로로 늘어난 비율만큼 배율(0.6~3)을 바꾼다
  function bindResize(box,it,lock,after){
    if(!box||box._rsBound)return;box._rsBound=true;
    var grip=box.querySelector('.lgrip');
    if(!grip){grip=document.createElement('span');grip.className='lgrip';grip.title='끌어서 크기 조절 (두 번 누르면 원래 크기·자리로)';box.appendChild(grip);}
    var rs=null;
    function curScale(){return (it.xy&&+it.xy.labScale)||1;}
    function rsMove(e){
      var p=evPt(e);if(!p||!rs)return;
      var d=(p.x-rs.x)+(p.y-rs.y)*0.6,sc=Math.max(0.6,Math.min(3,rs.s*(rs.w+d)/rs.w));
      sc=Math.round(sc*20)/20;box.style.setProperty('--ls',sc);rs.cur=sc;
      e.preventDefault();e.stopPropagation();
    }
    function rsUp(){
      document.removeEventListener('mousemove',rsMove,true);document.removeEventListener('mouseup',rsUp,true);
      document.removeEventListener('touchmove',rsMove,{capture:true});document.removeEventListener('touchend',rsUp,true);
      lock(false);box.classList.remove('resizing');
      if(rs&&rs.cur&&rs.cur!==rs.s&&it.xy){
        if(rs.cur===1)delete it.xy.labScale;else it.xy.labScale=rs.cur;
        onSave();status('🏷️ '+it.label+' 이름표 크기 '+Math.round(rs.cur*100)+'%(저장됨). 두 번 누르면 원래대로.');
        if(after)after();
      }
      rs=null;
    }
    function rsDown(e){
      var p=evPt(e);if(!p)return;
      rs={x:p.x,y:p.y,s:curScale(),w:Math.max(30,box.getBoundingClientRect().width)};
      lock(true);box.classList.add('resizing');
      document.addEventListener('mousemove',rsMove,true);document.addEventListener('mouseup',rsUp,true);
      document.addEventListener('touchmove',rsMove,{passive:false,capture:true});document.addEventListener('touchend',rsUp,true);
      e.preventDefault();e.stopPropagation();
    }
    grip.addEventListener('mousedown',rsDown);
    grip.addEventListener('touchstart',rsDown,{passive:false});
    grip.addEventListener('click',function(e){e.stopPropagation();});
  }
  // 지도 종류와 무관한 이름표 끌기. h = {base(), tip(dx,dy), lock(on), click(), reset(), toLL(ox,oy)?}
  // toLL(화면 오프셋 → [위도,경도])을 주면(필지 이름표) 화살촉도 끌어 옮긴다 — 저장 _xy.tipLL
  function dragLabel(root,it,h){
    var wrap=root.querySelector('.mkr'),box=root.querySelector('.lab');
    if(!wrap||!box)return;
    var r={it:it},grab=!!h.toLL;
    var start=null,base=[0,0],moved=false;
    function paint(dx,dy){
      box.style.left=dx+'px';box.style.top=dy+'px';
      var svg=wrap.querySelector('svg.ldr');
      if(svg)svg.outerHTML=leader(dx,dy,it.color,h.tip(dx,dy),grab);
    }
    if(grab)dragTip(wrap,box,it,h);
    function onMove(e){
      var p=evPt(e);if(!p||!start)return;
      moved=true;
      paint(Math.round(base[0]+p.x-start.x),Math.round(base[1]+p.y-start.y));
      e.preventDefault();
    }
    function onUp(){
      document.removeEventListener('mousemove',onMove,true);
      document.removeEventListener('mouseup',onUp,true);
      document.removeEventListener('touchmove',onMove,{capture:true});
      document.removeEventListener('touchend',onUp,true);
      h.lock(false);
      if(moved){
        r.it.xy.labOff=[parseInt(box.style.left,10)||0,parseInt(box.style.top,10)||0];
        onSave();
        status('🏷️ '+r.it.label+' 이름표를 옮겼습니다(저장됨). '+(r.it.boundaryLeader?'화살촉은 필지 경계를 가리킵니다.':'필지와 화살촉은 그대로입니다.'));
      }else if(start){
        h.click();   // 끌지 않고 그냥 눌렀으면 종전처럼 설명을 띄운다
      }
      start=null;
    }
    bindResize(box,it,h.lock,function(){var svg=wrap.querySelector('svg.ldr');if(svg){var b=h.base();svg.outerHTML=leader(b[0],b[1],it.color,h.tip(b[0],b[1]),grab);}});
    function onDown(e){
      if(e.target&&e.target.classList&&e.target.classList.contains('lgrip'))return;
      var p=evPt(e);if(!p)return;
      start=p;moved=false;
      base=h.base();
      h.lock(true);
      document.addEventListener('mousemove',onMove,true);
      document.addEventListener('mouseup',onUp,true);
      document.addEventListener('touchmove',onMove,{passive:false,capture:true});
      document.addEventListener('touchend',onUp,true);
      e.preventDefault();e.stopPropagation();
    }
    box.style.cursor='move';
    box.addEventListener('mousedown',onDown);
    box.addEventListener('touchstart',onDown,{passive:false});
    // 클릭이 지도까지 올라가면 Leaflet이 방금 연 설명창을 바로 닫아 버린다
    box.addEventListener('click',function(e){e.stopPropagation();});
    // 두 번 누르면 자동 배치로 되돌린다(지도 확대가 같이 걸리지 않게 막는다)
    box.addEventListener('dblclick',function(e){
      e.preventDefault();e.stopPropagation();
      // 두 번 누르면 첫 클릭으로 열린 설명이 남으므로 reset에서 닫아 준다
      if(r.it.xy){delete r.it.xy.labOff;delete r.it.xy.labScale;}
      onSave();h.reset();
      status('🏷️ '+r.it.label+' 이름표를 원래 자리·크기로 되돌렸습니다.');
    });
  }

  // 점 핀(집합건물)을 직접 옮기면 그 자리로 위치를 고친다
  function moved(it,p){
    var old=it.xy||{};
    it.xy=it.o._xy={x:p.lng,y:p.lat,addr:old.addr,q:old.q,manual:true};
    if(old.labOff)it.xy.labOff=old.labOff;      // 점을 옮겨도 사용자가 정한 이름표 자리·크기는 그대로
    if(old.labScale)it.xy.labScale=old.labScale;
    onSave();
    status('📍 '+it.label+' 위치를 직접 옮겼습니다(저장됨). 「주소 다시 찾기」를 누르면 되돌아갑니다.');
  }

  // 카카오맵에 그리기 — Leaflet draw()와 같은 규칙(숨김·묶음 이름표·채택 채우기)을 카카오 도형으로 옮긴 것.
  // 이름표 끌기·두 번 눌러 되돌리기·설명창은 같고, 점 핀(집합건물 사례)만 카카오에서는 끌 수 없다.
  function kdraw(){
    if(!kakaoOn())return;
    var K=window.kakao.maps,proj=kmap.getProjection();
    kobjs.forEach(function(o){o.setMap(null);});kobjs=[];
    if(kinfo)kinfo.close();
    function px(la,ln){var p=proj.containerPointFromCoords(new K.LatLng(la,ln));return {x:p.x*ks,y:p.y*ks};}   // 화면 픽셀(세밀 확대 배율 반영)
    function bbox(geos){
      var b=null;
      geos.forEach(function(g){eachRing(g,function(ring){ring.forEach(function(c){
        if(!b)b={s:c[1],n:c[1],w:c[0],e:c[0]};
        else{b.s=Math.min(b.s,c[1]);b.n=Math.max(b.n,c[1]);b.w=Math.min(b.w,c[0]);b.e=Math.max(b.e,c[0]);}
      });});});
      return b;
    }
    function info(it,ll){
      if(!kinfo)kinfo=new K.InfoWindow({removable:true});
      kinfo.setContent('<div style="padding:6px 22px 6px 8px;font-size:12px;line-height:1.5;min-width:160px;white-space:nowrap">'+popup(it)+'</div>');
      kinfo.setPosition(ll);kinfo.open(kmap);
    }
    var n=0,dn=0,groups=Object.create(null);
    items.forEach(function(it){
      if(!it.labelGroup||!it.xy||isHid(it))return;
      var g=groups[it.labelGroup]||(groups[it.labelGroup]={leader:it,features:[]});
      if(it.xy.geom){g.features.push(it.xy.geom);if(!g.leader.xy.geom)g.leader=it;}
    });
    items.forEach(function(it){
      if(!it.xy)return;
      var myN=it.xy.geom?n++:0;   // 번호는 숨김과 상관없이(Leaflet과 같은 방향)
      var myD=(!it.xy.geom&&it.leaderLabel)?dn++:0;   // 화살표 이름표 점 핀 방향 번호(같은 규칙)
      if(isHid(it))return;
      var geos=null;
      if(it.xy.geom){
        geos=[it.xy.geom];
        eachRing(it.xy.geom,function(ring){
          var pg=new K.Polygon({map:kmap,path:ring.map(function(c){return new K.LatLng(c[1],c[0]);}),
            strokeColor:it.color,strokeWeight:it.pick?4:3,strokeOpacity:1,
            fillColor:it.color,fillOpacity:it.pick?0.16:0.01});   // 0.01 = 안 칠한 듯 보여도 안쪽을 누를 수 있게
          K.event.addListener(pg,'click',function(e){info(it,e.latLng);});
          kobjs.push(pg);
        });
      }
      var group=it.labelGroup&&groups[it.labelGroup];
      if(group&&group.leader!==it)return;           // 묶음은 이름표 하나만
      if(group&&group.features.length){geos=group.features;myN=0;}
      var root=document.createElement('div'),pos;
      if(geos){
        var b=bbox(geos);if(!b)return;
        pos=new K.LatLng((b.s+b.n)/2,(b.w+b.e)/2);
        var hw,hh,origin;
        var calc=function(){
          var nw=px(b.n,b.w),se=px(b.s,b.e);origin=px(pos.getLat(),pos.getLng());
          hw=Math.abs(se.x-nw.x)/2;hh=Math.abs(se.y-nw.y)/2;
        };
        var tip=function(dx,dy){
          calc();
          var t=manTip(it);if(t){var tp=px(t[0],t[1]);return [Math.round((tp.x-origin.x)*10)/10,Math.round((tp.y-origin.y)*10)/10];}   // 직접 옮긴 화살촉
          return it.boundaryLeader?tipFor({type:'GeometryCollection',geometries:geos},px,origin,dx,dy):null;
        };
        var base=function(){calc();return offsetFor(it,myN,hw,hh);};
        var o=base();
        root.innerHTML=parcelHtml(it,o[0],o[1],tip(o[0],o[1]));
        dragLabel(root,it,{base:base,tip:tip,
          // 화면 오프셋 → 위·경도: 화면 픽셀 ÷ 세밀 확대 배율 = 카카오 내부 좌표
          toLL:kCanProject()?function(ox,oy){calc();var c=proj.coordsFromContainerPoint(new K.Point((origin.x+ox)/ks,(origin.y+oy)/ks));return [c.getLat(),c.getLng()];}:null,
          lock:kLock,
          click:function(){info(it,pos);},
          reset:function(){kdraw();}});
      }else if(it.leaderLabel){
        pos=new K.LatLng(it.xy.y,it.xy.x);
        var dbase=function(){return dotBase(it,myD);},d0=dbase();
        root.innerHTML=dotLeaderHtml(it,d0[0],d0[1]);
        root.addEventListener('click',function(e){e.stopPropagation();info(it,pos);});
        if(it.labelHidden)bindResize(root.querySelector('.lab'),it,kLock);
        else dragLabel(root,it,{base:dbase,tip:function(dx,dy){return dotTip(it,dx,dy);},
          lock:kLock,
          click:function(){info(it,pos);},
          reset:function(){kdraw();}});
      }else{
        pos=new K.LatLng(it.xy.y,it.xy.x);
        root.innerHTML=dotHtml(it);
        root.addEventListener('click',function(e){e.stopPropagation();info(it,pos);});
        bindResize(root.querySelector('.lab'),it,kLock);
      }
      var ov=new K.CustomOverlay({map:kmap,position:pos,content:root,xAnchor:0,yAnchor:0,zIndex:it.pick?3:2,clickable:true});
      kobjs.push(ov);
    });
  }
  // Leaflet이 맞춘 화면(범위)을 카카오로 옮기고 다시 그린다
  function ksync(keepView){
    if(!kakaoOn())return;
    if(!keepView){var c=map.getCenter();kmap.setCenter(new window.kakao.maps.LatLng(c.lat,c.lng));kZoomTo(map.getZoom());return;}
    kdraw();
  }

  // keepView=true면 화면 위치를 그대로 두고 다시 그리기만 한다(핀을 옮긴 직후 등)
  function draw(keepView){
    drawLeaflet(keepView);
    ksync(keepView);
  }
  function drawLeaflet(keepView){
    markers.forEach(function(m){map.removeLayer(m);});markers=[];
    shapes.forEach(function(s){map.removeLayer(s);});shapes=[];
    labeled=[];
    var pts=[],bnd=null,n=0,dn=0,groups=Object.create(null);
    items.forEach(function(it){
      if(!it.labelGroup||!it.xy||isHid(it))return;
      var g=groups[it.labelGroup]||(groups[it.labelGroup]={leader:it,features:[]});
      if(it.xy.geom){g.features.push(it.xy.geom);if(!g.leader.xy.geom)g.leader=it;}
    });
    Object.keys(groups).forEach(function(k){var g=groups[k];
      if(g.features.length)g.poly=L.featureGroup(g.features.map(function(geom){return L.geoJSON(geom);}));
    });
    items.forEach(function(it){
      if(!it.xy)return;
      // 이름표 방향 번호는 숨김과 상관없이 매긴다 — 체크를 껐다 켤 때마다 이름표가 딴 쪽으로 튀지 않게
      var myN=it.xy.geom?n++:0;
      var myD=(!it.xy.geom&&it.leaderLabel)?dn++:0;   // 화살표 이름표 점 핀 방향 번호(같은 규칙)
      if(isHid(it))return;
      var ll=[it.xy.y,it.xy.x],icon,myPoly=null;
      if(it.xy.geom){
        // 채우기는 **선정된 것(본건·채택 사례)에만**. 나머지는 테두리만 — 필지가 겹칠 때 색이 쌓여
        // 바탕지도·지적선이 가려지는 것을 막는다. 안 채운 필지도 `fill:true`는 그대로 둬야
        // 필지 **안쪽을 눌러도 설명창이 뜬다**(이름표를 멀리 치워 뒀을 때 누를 곳).
        var poly=L.geoJSON(it.xy.geom,{style:{color:it.color,weight:it.pick?4:3,opacity:1,
          fill:true,fillColor:it.color,fillOpacity:it.pick?0.16:0}}).addTo(map);
        poly.bindPopup(popup(it));   // 필지를 눌러도 설명이 뜬다(이름표를 멀리 치워 뒀을 때)
        shapes.push(poly);
        var pb=poly.getBounds();
        if(pb.isValid()){
          ll=[pb.getCenter().lat,pb.getCenter().lng];
          bnd=bnd?bnd.extend(pb):L.latLngBounds(pb.getSouthWest(),pb.getNorthEast());
        }
        myPoly=poly;
        icon=parcelIcon(it,myN,myPoly);
      }else{
        icon=it.leaderLabel?dotLeaderIcon(it,myD):dotIcon(it);
      }
      pts.push(ll);
      var group=it.labelGroup&&groups[it.labelGroup];
      if(group&&group.leader!==it)return; // 경계·팝업은 전부 유지하고 묶음 이름표만 하나 표시
      if(group&&group.poly){
        myPoly=group.poly;var center=myPoly.getBounds().getCenter();ll=[center.lat,center.lng];
        icon=parcelIcon(it,0,myPoly);myN=0;
      }
      // 필지형 마커는 필지 중심에 못 박는다(화살촉 고정) — 이름표만 따로 끌 수 있게 한다.
      // 점 핀(집합건물)은 종전대로 마커째 끌어서 위치를 고친다.
      var m=L.marker(ll,{icon:icon,draggable:!myPoly,title:myPoly?'':(it.label+' — '+it.loc),
        zIndexOffset:it.pick?1000:0}).addTo(map);
      m.bindPopup(popup(it));
      if(!myPoly)m.on('dragend',function(){moved(it,m.getLatLng());});
      markers.push(m);
      if(myPoly){var rec={marker:m,it:it,n:myN,poly:myPoly};labeled.push(rec);bindLabelDrag(rec);}
      else if(it.leaderLabel&&!it.labelHidden)bindDotDrag(m,it,myD);   // 이름표 끌기 + 크기 조절(dragLabel 안에서)
      else{var de=m.getElement();bindResize(de&&de.querySelector('.lab'),it,function(on){if(m.dragging){if(on)m.dragging.disable();else m.dragging.enable();}if(map.dragging){if(on)map.dragging.disable();else map.dragging.enable();}});}   // 점 핀도 이름표 크기 조절
    });
    if(keepView)return;
    pts.forEach(function(p){bnd=bnd?bnd.extend(p):L.latLngBounds(p,p);});
    if(pts.length===1&&!shapes.length)map.setView(pts[0],17);
    else if(bnd&&bnd.isValid())map.fitBounds(bnd,{padding:[55,55],maxZoom:18});
  }

  // force=true면 저장해 둔 좌표(직접 옮긴 핀 포함)를 버리고 주소를 다시 조회한다
  function refresh(list,force){
    if(!window.L||!map)return Promise.resolve();
    items=(list||[]).filter(function(it){return it&&String(it.loc||'').trim();});
    var missEl=el(opt.miss);
    if(!items.length){
      draw();if(missEl)missEl.innerHTML='';
      status(opt.emptyMsg||'소재지가 입력된 항목이 없습니다.');
      return Promise.resolve();
    }
    status('주소 조회 중… (0/'+items.length+')');
    var done=0,miss=[],retry=[],key=getKey();
    return Promise.all(items.map(function(it){
      var q=query(it.loc,it.region),cached=it.o._xy;
      var usable=cached&&isFinite(cached.x)&&isFinite(cached.y);
      if(force&&cached){delete cached.geom;delete cached.geomTried;}   // 다시 찾기면 필지 도형도 새로
      if(!force&&usable&&cached.q===q){it.xy=cached;done++;return Promise.resolve();}
      return geocode(q,key).then(function(v){
        done++;status('주소 조회 중… ('+done+'/'+items.length+')');
        if(v){it.xy=it.o._xy=v;return;}
        retry.push({it:it,q:q,cached:usable?cached:null});
      });
    })).then(function(){
      // 본건 시군구를 붙여 못 찾은 것 — 동·지번만으로 한 번 더(본건과 다른 구의 사례). 기준점 = 먼저 찾은 첫 항목(본건)
      if(!retry.length)return;
      var r0=items.filter(function(i){return i.xy&&isFinite(i.xy.x);})[0],ref=r0?{x:r0.xy.x,y:r0.xy.y}:null;
      status('다른 시·군·구에서 찾는 중… ('+retry.length+'곳)');
      return Promise.all(retry.map(function(r){
        return geocodeLoose(r.it.loc,r.it.region,r.it.region2,ref,key,r.q).then(function(v){
          if(v){r.it.xy=r.it.o._xy=v;return;}
          if(r.cached){r.it.xy=r.cached;miss.push(r.it.label+'(주소 재조회 실패 — 이전 위치 유지)');return;}
          miss.push(r.it.label+' “'+r.it.loc+'”');
        });
      }));
    }).then(function(){
      // 필지 경계 — poly를 요청한 항목(토지)만. 한 번 시도한 것은 다시 부르지 않는다.
      var need=items.filter(function(it){return it.poly&&it.xy&&!it.xy.geom&&it.xy.geomTried!==2;});
      if(!need.length)return;
      var pn=0;
      status('필지 경계 불러오는 중… (0/'+need.length+')');
      return Promise.all(need.map(function(it){
        var q=(it.xy.pnu&&!it.xy.manual)?{pnu:it.xy.pnu}:{x:it.xy.x,y:it.xy.y};
        return parcel(q,key).then(function(g){
          pn++;status('필지 경계 불러오는 중… ('+pn+'/'+need.length+')');
          it.xy.geomTried=2;   // 2 = 큰 도형 줄여 쓰기(slimGeom) 뒤의 시도. 옛 표시(true)는 한 번 다시 받아 본다
          var sg=g&&slimGeom(g);if(sg)it.xy.geom=sg;
        });
      }));
    }).then(function(){
      draw();onSave();
      var ok=items.filter(function(i){return i.xy&&!isHid(i);}).length;
      var hid=items.filter(function(i){return i.xy&&isHid(i);}).length;
      var want=items.filter(function(i){return i.poly&&i.xy;}).length;
      var far=[];items.forEach(function(i){if(i.xy&&i.xy.far&&far.indexOf(i.label)<0)far.push(i.label);});
      var got=items.filter(function(i){return i.xy&&i.xy.geom;}).length;
      // 필지 경계를 한 건도 못 받으면 조용히 점만 찍히므로 이유를 알려 준다(키에 데이터API 권한이 없는 경우)
      var pmsg=want?(got?(' · 필지 경계 '+got+'/'+want):' · 필지 경계를 못 받아 점으로 표시합니다(브이월드 키에 데이터API 권한 확인 필요)'):'';
      status('✅ '+ok+'곳 표시'+(hid?(' · 체크를 꺼 '+hid+'곳 숨김'):'')+(miss.length?(' · '+miss.length+'곳 실패'):'')+(far.length?(' · 본건과 다른 시·군·구에서 찾음 '+far.length+'곳('+far.join(', ')+')'):'')+pmsg+(force?' (주소로 다시 찾음)':''),want&&!got);
      if(missEl)missEl.innerHTML=miss.length?
        ('⚠️ 위치를 못 찾은 항목: <b>'+miss.map(esc).join('</b> / <b>')+'</b> — 소재지 칸의 지번을 확인하거나, 지도에서 비슷한 핀을 끌어다 놓아 주세요.'):'';
    });
  }

  // 지도를 띄우고(처음이면 Leaflet을 내려받고) 목록을 그린다. 숨어 있던 탭에서 열려도 크기를 다시 잡는다.
  function open(list,force){
    return load().then(function(){
      injectCss();
      if(!map){
        // 세밀 확대: +/−·휠 한 번에 0.25단계(약 1.19배). 휠 300px = 한 레벨 → 마우스 한 칸이 0.25단계
        map=L.map(opt.box,{zoomSnap:ZSTEP,zoomDelta:ZSTEP,wheelPxPerZoomLevel:300}).setView(opt.center||[37.5665,126.9780],opt.zoom||16);
        applyBase();   // 처음 띄울 때는 사용자 선택으로 치지 않는다(브이월드가 막히면 OSM 자동 대체 허용)
        L.control.scale({imperial:false}).addTo(map);
        map.on('zoomend',relabel);   // 확대·축소에 맞춰 이름표를 필지 바깥으로 다시 민다
        ['mousedown','touchstart','click','dblclick'].forEach(function(t){map.getContainer().addEventListener(t,onLx,true);});
      }
      map.invalidateSize();
      if(kakaoOn())kmap.relayout();   // 숨은 탭에서 열렸으면 카카오도 크기를 다시 잡는다
      return refresh(list===undefined?items:list,force);
    }).catch(function(e){status(e.message,true);});
  }

  // 좌표를 다시 조회하지 않고 이름표만 다시 그린다 — 새로 생긴(좌표 없는) 항목이 있으면 평소처럼 refresh
  function restyle(list){
    if(!window.L||!map)return Promise.resolve();
    var next=(list||[]).filter(function(it){return it&&String(it.loc||'').trim();}),need=false;
    next.forEach(function(it){
      var c=it.o&&it.o._xy;
      if(c&&isFinite(c.x)&&isFinite(c.y)&&c.q===query(it.loc,it.region)&&(!it.poly||c.geom||c.geomTried===2))it.xy=c;else need=true;
    });
    if(need)return refresh(next,false);
    items=next;draw(true);return Promise.resolve();
  }

  return {
    open:open, refresh:refresh, restyle:restyle, setBase:setBase, toggleOverlay:toggleOverlay, setVisible:setVisible,
    status:status, items:function(){return items;},
    leaflet:function(){return map;}, markers:function(){return markers;}, kakao:function(){return kmap;},
    zoom:function(){return kakaoOn()?kz:(map?map.getZoom():null);}, zoomTo:function(z){if(kakaoOn())kZoomTo(z);else if(map)map.setZoom(fineZoom(Math.min(19,z)));}
  };
}

window.ArapMap={_slimGeom:slimGeom,create:create,load:load,geocode:geocode,query:query,sggOfAddr:sggOfAddr,dist:dist,distText:distText};
})();
