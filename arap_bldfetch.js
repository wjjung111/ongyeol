/*
 * Ongyeol — 건축물대장 프록시 호출 안전장치 (window.ArapBldFetch) — 2026-11-30
 *
 * 국토부 건축HUB(공공데이터포털)는 간헐적으로 타임아웃·5xx·XML 오류(JSON 요청인데도)를 돌려준다.
 * 예전엔 한 번 실패하면 그대로 「조회 실패」였고, 건축물대장.html·토지건물.html은 한 번 실패하면
 * 그 화면이 닫힐 때까지 모든 조회가 「수동 붙여넣기」로 넘어갔다.
 *
 * 하는 일
 *  1) 일시 장애(네트워크·타임아웃·5xx·XML/HTML 응답·SERVICE_TIMEOUT 등)는 잠깐 쉬었다 자동으로 다시(최대 3번).
 *  2) 일일 한도 초과·인증키 문제는 다시 해도 안 되므로 바로 알아듣는 말로 알림.
 *  3) 한 화면에서 동시에 나가는 호출을 4개로 제한(건물 비교 카드 여러 개가 한꺼번에 열릴 때 몰림 방지).
 *  4) 이 화면이 열려 있는 동안 같은 주소(같은 URL)의 성공 응답은 다시 부르지 않음(한도 절약).
 *
 * 사용: ArapBldFetch.json(url) → Promise<응답 JSON>. 실패하면 Error(.kind = quota|key|temp|rate|net|bad).
 * 쓰는 곳: arap_bldrgst.js(집건 불러오기·건물 비교), 건축물대장.html, 토지건물.html
 * Copyright (c) 2026 정우진 감정평가사. All Rights Reserved.
 */
(function(){
'use strict';
var CFG={maxPar:4,tries:3,timeout:15000,wait:[800,2000],waitRate:[2500,5000],jitter:400};
var active=0,queue=[],MEMO={};
function slot(){return new Promise(function(res){if(active<CFG.maxPar){active++;res();}else queue.push(res);});}
function release(){var n=queue.shift();if(n)n();else active--;}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}

var MSG={
  quota:'공공데이터포털 하루 호출 한도를 넘었습니다 — 한국시간 자정이 지나면 풀립니다(급하면 세움터·정부24에서 대장을 직접 보세요).',
  key:'공공데이터포털 인증키 문제입니다 — 프록시의 DATAGO_KEY(활용신청 만료·변경) 확인이 필요합니다.',
  temp:'국토부 건축물대장 서버가 응답하지 않습니다(자동으로 3번 다시 시도함) — 1~2분 뒤 다시 조회해 주세요.',
  rate:'짧은 시간에 조회가 몰려 공공데이터포털이 잠시 막았습니다(자동으로 다시 시도함) — 잠시 뒤 다시 조회해 주세요.',
  net:'프록시 서버에 접속하지 못했습니다(인터넷 연결 또는 프록시 일시 장애, 자동으로 3번 다시 시도함) — 잠시 뒤 다시 조회해 주세요.'
};

// 응답 → 정상이면 null, 아니면 오류 종류. info에 원인 글자(코드·메시지)를 적어 둔다.
function classify(status,text,json,info){
  var code='',msg='';
  if(json){
    var h=json.response&&json.response.header;
    if(h){code=String(h.resultCode==null?'':h.resultCode).trim();msg=String(h.resultMsg||'');}
    if(json.error)msg=String(json.error);
    var x=json.OpenAPI_ServiceResponse&&json.OpenAPI_ServiceResponse.cmmMsgHeader;
    if(x){code=String(x.returnReasonCode||'');msg=String(x.returnAuthMsg||x.errMsg||'');}
  }else{
    var m=/<returnReasonCode>\s*(\d+)\s*</.exec(text);if(m)code=m[1];
    var a=/<returnAuthMsg>\s*([^<]+)</.exec(text)||/<resultMsg>\s*([^<]+)</.exec(text)||/<errMsg>\s*([^<]+)</.exec(text);if(a)msg=a[1].trim();
    var rc=/<resultCode>\s*(\w+)\s*</.exec(text);if(!code&&rc)code=rc[1];
    if(!msg)msg=String(text||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,80);
  }
  var all=code+' '+msg;
  info.why=('HTTP '+status+(code?' · '+code:'')+(msg?' · '+msg:'')).slice(0,140);
  if(code==='22'||/LIMITED_NUMBER|QUOTA/i.test(all))return 'quota';
  if(/^(20|30|31|32)$/.test(code)||/SERVICE_KEY_IS_NOT_REGISTERED|DEADLINE_HAS_EXPIRED|UNREGISTERED_IP|SERVICE_ACCESS_DENIED|DATAGO_KEY/i.test(all))return 'key';
  if(status===429||/rate limit|too many/i.test(all))return 'rate';
  if(status>=500||/TIME_?OUT|HTTP_ERROR|UNKNOWN_ERROR|APPLICATION_ERROR|연결\s*실패/i.test(all)||/^(0?1|0?4|0?5|99)$/.test(code))return 'temp';
  if(!json)return 'temp'; // JSON이 아닌 응답(XML 오류·HTML 오류 페이지) — 대개 일시 장애
  if(status>=400)return 'bad';
  return null;
}
function makeErr(kind,why){
  var e=new Error((MSG[kind]||'건축물대장 조회 실패')+(why?' (원인: '+why+')':''));
  e.kind=kind;e.why=why||'';return e;
}

function once(url){
  var ctl=typeof AbortController!=='undefined'?new AbortController():null,timer=null;
  if(ctl)timer=setTimeout(function(){ctl.abort();},CFG.timeout);
  return fetch(url,ctl?{signal:ctl.signal}:undefined).then(function(r){
    return r.text().then(function(t){return{status:r.status,text:t};});
  }).then(function(res){
    clearTimeout(timer);
    // 22자리 대장 고유번호(mgmBldrgstPk)는 숫자로 읽으면 끝자리가 뭉개져 서로 다른 동이 같은 번호가 된다 → 글자로 읽는다(2026-12-08)
    res.text=String(res.text||'').replace(/"(mgmBldrgstPk|mgmUpBldrgstPk)"\s*:\s*(\d{16,})/g,'"$1":"$2"');
    var j=null;try{j=JSON.parse(res.text);}catch(e){}
    var info={},kind=classify(res.status,res.text,j,info);
    if(kind)return{kind:kind,why:info.why};
    return{data:j,text:res.text};
  },function(e){
    clearTimeout(timer);
    var to=e&&e.name==='AbortError';
    return{kind:to?'temp':'net',why:to?'응답 '+Math.round(CFG.timeout/1000)+'초 넘게 없음':String(e&&e.message||e).slice(0,80)};
  });
}

async function json(url){
  if(MEMO[url])return JSON.parse(MEMO[url]);
  var last=null;
  for(var i=0;i<CFG.tries;i++){
    if(i){
      var w=(last&&last.kind==='rate'?CFG.waitRate:CFG.wait);
      await sleep((w[Math.min(i-1,w.length-1)]||0)+Math.floor(Math.random()*CFG.jitter));
    }
    await slot();
    var r;try{r=await once(url);}finally{release();}
    if(!r.kind){MEMO[url]=r.text;return r.data;}
    last=r;
    try{console.warn('[건축물대장] '+(i+1)+'번째 실패 — '+r.kind+' · '+r.why);}catch(e){}
    if(r.kind==='quota'||r.kind==='key'||r.kind==='bad')break; // 다시 해도 안 되는 것
  }
  throw makeErr(last.kind,last.why);
}

window.ArapBldFetch={json:json,classify:classify,_cfg:CFG,_memo:MEMO};
})();
