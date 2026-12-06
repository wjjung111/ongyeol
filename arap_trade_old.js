/*
  거래사례가 선정 기간(도시지역 3년)을 넘겼는지 (arap_trade_old.js) — 집합건물 앱 「사례선정이유」 문장 서두.
  - 선정한 거래사례의 거래시점이 기준시점에서 3년 넘게 앞서면 「비교적 최근의 거래사례로서,」라고 쓸 수 없다
    (감정평가 실무기준 [610-1.5.3.1] — 특별한 사유가 있으면 초과 가능, 그 사유를 적는다). 2026-12-06 사용자 요청.
  - 날짜를 못 읽으면 종전 문장 그대로.
*/
(function(g){
  function dn(s){var m=String(s==null?'':s).match(/(\d{4})\s*[.\-\/]?\s*(\d{1,2})\s*[.\-\/]?\s*(\d{1,2})/);return m?(+m[1])*10000+(+m[2])*100+(+m[3]):null;}
  function over(trade,base,years){var t=dn(trade),b=dn(base);return t!=null&&b!=null&&t<b-(years||3)*10000;}
  var RECENT='비교적 최근의 거래사례로서,',OLD='기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한 거래사례이나,';
  // trades: 선정한 사례의 거래시점(하나 또는 배열) — 하나라도 3년을 넘으면 초과 문장
  function lead(trades,base){var a=Array.isArray(trades)?trades:[trades];return a.some(function(t){return over(t,base,3);})?OLD:RECENT;}
  g.arapTradeOld={over:over,lead:lead,RECENT:RECENT,OLD:OLD};
})(typeof window!=='undefined'?window:globalThis);
