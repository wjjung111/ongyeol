// 집건 「사례선정이유」 서두 — 선정 사례가 기준시점에서 3년 넘으면 「비교적 최근」 대신 3년 초과 문장(2026-12-06)
const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
require(path.join(root,'arap_trade_old.js'));
const T=globalThis.arapTradeOld;
assert.equal(T.lead('2026.05.01','2026.12.31'),'비교적 최근의 거래사례로서,');
assert.equal(T.lead('2023.12.31','2026.12.31'),T.RECENT,'꼭 3년은 이내');
assert.equal(T.lead('2023.12.30','2026.12.31'),'기준시점으로부터 3년 이내의 적정한 거래사례가 없어 3년을 초과한 거래사례이나,');
assert.equal(T.lead(['2026.01.01','2020/8/5'],'2026.12.31'),T.OLD,'여러 선정 사례 중 하나라도 넘으면');
assert.equal(T.lead('','2026.12.31'),T.RECENT,'날짜 없으면 종전');
assert.equal(T.lead('20200805','20261231'),T.OLD);
const h=fs.readFileSync(path.join(root,'s3r86w8a.html'),'utf8');
assert.ok(h.includes('<script src="arap_trade_old.js"></script>'),'집건 앱이 파일을 읽음');
assert.equal((h.match(/\$\{_lead\} 본건과/g)||[]).length,8,'한글·워드 문장 8곳이 서두를 씀');
assert.equal((h.match(/data\["사례선정_서두"\]\|\|/g)||[]).length,2,'워드 문단 두 벌');
assert.ok(!/`비교적 최근의 거래사례로서, 본건과/.test(h),'고정 문장 없음');
console.log('jiphap_trade_old OK');
