// 프록시 7판 /eum: 토지이음 토지이용계획 HTML → 세 칸 글 (실제 페이지 망원동 413-5, 2026-12-15, EUC-KR)
const assert = require('assert');
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '문서', '클라우드플레어_프록시.js'), 'utf8');
const fn = src.slice(src.indexOf('function eumParse(html) {'));
const eumParse = new Function(fn + '\nreturn eumParse;')();
const html = new TextDecoder('euc-kr').decode(fs.readFileSync(path.join(__dirname, 'fixtures', 'eum_manwon413-5.html')));
const r = eumParse(html);
assert.strictEqual(r.kuk, '제2종일반주거지역(7층이하)');
assert.strictEqual(r.other, '가축사육제한구역<가축분뇨의 관리 및 이용에 관한 법률>, 대공방어협조구역<군사기지 및 군사시설 보호법>, 과밀억제권역<수도권정비계획법>, (한강)폐기물매립시설 설치제한지역<한강수계 상수원수질개선 및 주민지원 등에 관한 법률>');
assert.ok(r.sihang.startsWith('중점경관관리구역(2016-11-24)((한강변) 서울특별시 공고 제2016-2272호),토지거래계약에관한허가구역(2025-08-21)'));
assert.ok(!/layer|자세히|중층 중심/.test(r.kuk + r.other + r.sihang), '설명 팝업 글이 섞이면 안 됨');
assert.strictEqual(eumParse('<html>없음</html>'), null);

// 앱의 토이계 정리(집건 cleanToice)에 그대로 넣으면 한 줄로 이어짐
const jip = fs.readFileSync(path.join(__dirname, '..', 's3r86w8a.html'), 'utf8');
const i = jip.indexOf('const cleanToice=(raw)=>{');
const cleanToice = eval('(' + jip.slice(i, jip.indexOf('\n};', i) + 2).replace(/^const cleanToice=/, '') + ')');
const got = cleanToice(r.text);
assert.ok(got.startsWith('제2종일반주거지역(7층이하), 가축사육제한구역<가축분뇨의 관리 및 이용에 관한 법률>, '), got.slice(0, 120));
assert.ok(got.includes('과밀억제권역<수도권정비계획법>, (한강)폐기물매립시설') && got.includes('중점경관관리구역(2016-11-24)'));
assert.ok(!got.includes('\t') && !/「토지이용규제/.test(got));
console.log('eum_parse ok');
console.log(got);
