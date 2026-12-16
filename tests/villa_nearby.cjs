// 인근 연립다세대 실거래 엔진(arap_villa_nearby.js) 검증 (2026-12-15). 네트워크 없이 돈다.
const assert = require('assert/strict');
const path = require('path');
const V = require(path.join(__dirname, '..', 'arap_villa_nearby.js'));

// ── 실거래 묶기: 건물 = 시군구 + 법정동 + 지번, 면적, 건축년도, 기간 조건, 해제, 직거래, 신축 첫 거래 ──
const it = (o) => Object.assign({ dealYear: '2026', dealMonth: '5', dealDay: '3', dealAmount: '32,000', excluUseAr: '49.5', floor: '3',
  umdNm: '망원동', jibun: '413-5', mhouseNm: '해피빌', houseType: '다세대', buildYear: '2015', landAr: '24.12', dealingGbn: '중개거래', cdealType: ' ' }, o);
const lists = [{ code: '11440', items: [
  it({}),
  it({ dealMonth: '7', floor: '4', dealAmount: '33,500' }),
  it({ excluUseAr: '84.9' }),                          // 면적 밖
  it({ jibun: '400-1', buildYear: '2002' }),           // 연도 밖
  it({ jibun: '410', buildYear: '2025', dealYear: '2026' }), // 신축 첫 거래
  it({ jibun: '411', dealingGbn: '직거래', cdealType: 'O' }),
  it({ jibun: '' }),                                    // 지번 없음 → 버림
  it({ dealYear: '2023' }),                             // 기간 밖
] }];
const g = V.collect(lists, { area: 49.5, tol: 10, yearFrom: 2010, yearTo: 2026, from: '2024-12-15', to: '2026-12-15' });
assert.deepEqual(g.map(x => x.jibun).sort(), ['410', '411', '413-5']);
const b = g.find(x => x.jibun === '413-5');
assert.equal(b.trades.length, 2);
assert.equal(b.trades[0].date, '2026-07-03', '최근 거래가 앞');
assert.equal(b.trades[0].price, 335000000);
assert.equal(b.trades[0].land, 24.12);
assert.equal(b.name, '해피빌');
assert.equal(b.allN, 3, '면적 밖 거래도 기간 안 전체 건수에는 셈');
assert.equal(g.find(x => x.jibun === '410').trades[0].newSale, true);
const t411 = g.find(x => x.jibun === '411').trades[0];
assert.equal(t411.direct, true); assert.equal(t411.cancelled, true);
// 조건 없이 묶기(지도 회색 점용)
assert.equal(V.collect(lists, { area: 49.5, tol: null, from: '2024-12-15', to: '2026-12-15' }).length, 4);

// ── 건축물대장 요약: 주건축물만, 여러 동 합, 사용승인은 가장 이른 날 ──
const titles = [
  { mainAtchGbCdNm: '주건축물', bldNm: '해피빌', useAprDay: '20150612', totArea: '612.4', platArea: '330.1', hhldCnt: '0', hoCnt: '12', grndFlrCnt: '5', ugrndFlrCnt: '1', strctCdNm: '철근콘크리트구조', etcPurps: '다세대주택', rideUseElvtCnt: '1', indrAutoUtcnt: '0', oudrAutoUtcnt: '6', vlRat: '199.5' },
  { mainAtchGbCdNm: '주건축물', bldNm: '해피빌', useAprDay: '20150701', totArea: '100', hoCnt: '2', grndFlrCnt: '4', oudrAutoUtcnt: '1' },
  { mainAtchGbCdNm: '부속건축물', useAprDay: '20100101', totArea: '30', grndFlrCnt: '1' },
];
const s = V.bldSummary(titles, []);
assert.equal(s.apr, '20150612');
assert.equal(s.totArea, 712.4);
assert.equal(s.hhld, 14, '세대수 0이면 호수');
assert.equal(s.flr, 5); assert.equal(s.ugrnd, 1);
assert.equal(s.elev, 1); assert.equal(s.park, 7);
assert.equal(s.purps, '다세대주택'); assert.equal(s.vlRat, 199.5);
assert.equal(V.aprText(s.apr), '2015.06.12');
assert.equal(s.dongs, 2, '동 수 = 주건축물 표제부 수');
assert.equal(V.bldSummary(titles, [{ hhldCnt: '16', mainBldCnt: '3' }]).dongs, 3, '총괄표제부 주건축물수 우선');
// 총괄표제부가 있으면 세대수, 연면적은 총괄 값
assert.equal(V.bldSummary(titles, [{ hhldCnt: '16', totArea: '800' }]).hhld, 16);
assert.equal(V.bldSummary([], []), null);

// ── 지수 지역: 아파트 트리에서 권역 찾아 연립 지수 권역 → 시도 → 전국 ──
const apt = ['서울>강북지역>서북권>마포구', '서울>강남지역>동남권>강남구', '경기>경부1권>성남시>분당구', '경기>서해안권>화성시', '부산>동부산권>해운대구']
  .map((p, i) => ({ cls: 100 + i, path: p }));
const villa = ['전국', '서울', '서울>강북지역', '서울>강북지역>서북권', '서울>강남지역', '서울>강남지역>동남권', '경기', '경기>경부1권', '경기>서해안권', '경기>동부2권', '부산', '부산>동부산권', '제주']
  .map((p, i) => ({ cls: 500 + i, path: p }));
const paths = ch => ch.map(c => c.path);
assert.deepEqual(paths(V.villaChain('서울', '마포구', apt, villa)), ['서울>강북지역>서북권', '서울>강북지역', '서울', '전국']);
assert.deepEqual(paths(V.villaChain('경기', '성남시 분당구', apt, villa)), ['경기>경부1권', '경기', '전국']);
assert.deepEqual(paths(V.villaChain('경기', '화성시 동탄구', apt, villa)), ['경기>서해안권', '경기', '전국'], '새 구는 시로 찾음');
assert.deepEqual(paths(V.villaChain('경기', '양평군', apt, villa)), ['경기>동부2권', '경기', '전국'], '아파트 표에 없는 군은 추정 권역');
assert.deepEqual(paths(V.villaChain('부산', '해운대구', apt, villa)), ['부산>동부산권', '부산', '전국']);
assert.deepEqual(paths(V.villaChain('제주', '제주시', apt, villa)), ['제주', '전국']);

// ── 시점수정 ──
const idx = (cls, ym) => ({ '500|202605': 100, '500|202610': 102, '503|202605': 98, '503|202610': 103 })[cls + '|' + ym] || null;
const ch = V.villaChain('서울', '마포구', apt, villa);
const t = V.timeAdjust({ date: '2026-05-03', price: 320000000, area: 49.5 }, ch, '202610', idx, 49.5);
assert.ok(Math.abs(t.ratio - 103 / 98) < 1e-12);
assert.equal(t.idxName, '서북권'); assert.equal(t.idxNote, '');
assert.ok(Math.abs(t.sp - 320000000 * 103 / 98) < 1e-3);
const t2 = V.timeAdjust({ date: '2026-11-03', price: 1e8, area: 40 }, ch, '202610', idx, 50);
assert.equal(t2.ratio, 1); assert.equal(t2.sp, 1e8 / 40 * 50);
const t3 = V.timeAdjust({ date: '2026-05-03', price: 1e8, area: 40 }, [ch[1], ch[3]], '202610', idx, 40);
assert.equal(t3.idxNote, '지수 전국 사용');

// ── 말풍선 줄: 고른 항목만, LAB_FIELDS 순서, 본건은 거래 항목 없음 ──
const bb = { name: '해피빌', umd: '망원동', jibun: '413-5', dist: 230, info: s,
  trades: [{ date: '2026-07-03', floor: 4, area: 49.5, price: 335000000, land: 24.1, unit: 7000000, sp: 346500000 }, { date: '2026-05-03', floor: 3, area: 49.5, price: 320000000, land: 24.1, unit: 6800000, sp: 336600000 }] };
const L = V.labelLines(bb, ['name', 'hhld', 'apr', 'last', 'unit', 'dist']);
assert.equal(L.title, '해피빌');
assert.deepEqual(L.lines, ['230m', '사용승인 2015.06.12', '14세대 · 2개동', '㎡당 680~700만']);
assert.deepEqual(L.rows.head, ['계약시점', '층', '전용', '거래가', '㎡단가(원)']);
assert.deepEqual(L.rows.list, [['26.07.03', '4층', '49.50㎡', '3억 3,500만', '6,767,676'], ['26.05.03', '3층', '49.50㎡', '3억 2,000만', '6,464,646']], '거래 표: 최근순, 단가는 거래가 ÷ 전용');
assert.equal(L.rows.more, 0);
assert.equal(V.labelLines({ ...bb, trades: Array(7).fill(bb.trades[0]) }, ['last']).rows.more, 2, '5건 넘으면 외 n건');
const LS = V.labelLines({ subject: true, info: s }, ['apr', 'last', 'unit', 'elev']);
assert.equal(LS.title, '본건 해피빌');
assert.deepEqual(LS.lines, ['사용승인 2015.06.12', '승강기 1대']);
assert.equal(LS.rows, undefined, '본건 건물 거래 없으면 표 없음');
assert.equal(V.labelLines({ subject: true, info: s, trades: bb.trades }, ['last']).rows.list.length, 2, '본건 건물 거래도 한 건씩');
assert.equal(V.eokMan(320000000), '3억 2,000만');
assert.equal(V.eokMan(300000000), '3억');
assert.equal(V.eokMan(95000000), '9,500만');

// ── 말풍선 배치: 서로, 남의 핀과 안 겹침, 고정은 그대로 ──
const pts = [{ x: 100, y: 100, w: 120, h: 50 }, { x: 110, y: 105, w: 120, h: 50 }, { x: 300, y: 300, w: 80, h: 40, fixed: { dx: 5, dy: 6 } }, { x: 105, y: 95, w: 100, h: 40 }];
const pos = V.placeLabels(pts);
assert.deepEqual(pos[2], { dx: 5, dy: 6, fixed: true });
const box = i => ({ l: pts[i].x + pos[i].dx, t: pts[i].y + pos[i].dy, r: pts[i].x + pos[i].dx + pts[i].w, b: pts[i].y + pos[i].dy + pts[i].h });
const hit = (a, c) => a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(!hit(box(i), box(j)), `말풍선 ${i}, ${j} 겹침`);
for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) { if (pts[i].fixed) continue; // 고정은 사용자가 둔 자리
  const d = { l: pts[j].x - 8, t: pts[j].y - 8, r: pts[j].x + 8, b: pts[j].y + 8 };
  assert.ok(!hit(box(i), d), `말풍선 ${i}가 핀 ${j}를 가림`);
}
// 지시선 끝: 말풍선이 오른쪽 위면 왼쪽 아래 모서리 쪽
assert.deepEqual(V.leaderEnd(20, -60, 100, 40), { x: 20, y: -20 });
assert.deepEqual(V.leaderEnd(-50, -10, 100, 20), { x: 0, y: 0 });

console.log('villa_nearby ok');

// ── 비슷한 순: 사용승인, 전용, 거리 ──
const subjP = { yr: 2015, area: 49.5 };
const near = { dist: 50, built: 1995, info: null, trades: [{ area: 49.5 }] };
const like = { dist: 300, info: { apr: '20160301' }, trades: [{ area: 50 }] };
assert.ok(V.similarity(like, subjP) < V.similarity(near, subjP), '가까워도 20년 차이 나면 덜 비슷');
assert.ok(Math.abs(V.similarity(like, subjP) - (1 / 5 + 0.5 / 10 + 300 / 500)) < 1e-9);
console.log('villa_nearby similarity ok');

// ── 말풍선 토지 항목(용도지역, 이용상황, 도로접면, 공시지가) ──
const landB = { name: '해피빌', trades: [], info: null, land: { zone: '제2종일반주거지역', use: '다세대', road: '세로각지(가)', price: 7908000 } };
assert.deepEqual(V.labelLines(landB, ['zone', 'luse', 'road', 'jiga']).lines, ['제2종일주', '다세대', '세로각지(가)', '공시 791만/㎡']);
assert.deepEqual(V.labelLines({ name: 'x', trades: [] }, ['zone', 'jiga']).lines, [], '토지 자료 없으면 빈칸');
console.log('villa_nearby land labels ok');

// ── 이름 없는 건물: mhouseNm이 '(117-1)'처럼 지번 괄호 ──
const noName = V.collect([{ code: '11440', items: [it({ mhouseNm: '(117-1)', jibun: '117-1' })] }], { area: 49.5, tol: 10, from: '2026-01-01', to: '2026-12-31' });
assert.equal(noName[0].name, '', '괄호 지번은 건물명 아님');
console.log('villa_nearby noname ok');
