// arap_vworld_land.js — 브이월드 토지특성, 토지이용계획, 공시지가, GIS건물 정리(실제 응답 망원동 413-5, 2026-12-15)
const assert = require('assert');
const path = require('path');
const L = require(path.join(__dirname, '..', 'arap_vworld_land.js'));
const fx = require(path.join(__dirname, 'fixtures', 'vworld_land_manwon413-5.json'));

// 토지특성: 최근 연도 하나
const c = L.charOf(fx.char.landCharacteristicss.field);
assert.deepStrictEqual([c.year, c.jimok, c.area, c.zone, c.use, c.road, c.shape, c.height, c.price],
  [2026, '대', 103.8, '제2종일반주거지역', '다세대', '세로각지(가)', '세로장방', '평지', 7908000]);
assert.strictEqual(L.charOf([]), null);
assert.strictEqual(L.charOf([{ stdrYear: '2025', prposArea1Nm: '제1종일반주거지역', prposArea2Nm: '자연경관지구' }, { stdrYear: '2024', prposArea1Nm: 'x' }]).zone,
  '제1종일반주거지역, 자연경관지구', '최근 연도, 용도지역2 붙임');

// 토지이용계획: 포함/저촉/접함, 같은 이름 한 번
const u = L.landUseOf(fx.use.landUses.field);
assert.deepStrictEqual(u.zones, ['제2종일반주거지역']);
assert.ok(u.incl.includes('과밀억제권역') && u.incl.filter(x => /토지거래/.test(x)).length === 1, '토지거래허가 한 번만');
assert.ok(u.permit && !u.greenbelt);
assert.strictEqual(L.landUseLine(u), '저촉·접함 없음');
const u2 = L.landUseOf([
  { prposAreaDstrcCodeNm: '소로2류(폭 8m~10m)', cnflcAtNm: '저촉' },
  { prposAreaDstrcCodeNm: '소로2류(폭 8m~10m)', cnflcAtNm: '저촉' },
  { prposAreaDstrcCodeNm: '중로1류(폭 20m~25m)', cnflcAt: '3' },
  { prposAreaDstrcCodeNm: '개발제한구역', cnflcAtNm: '포함' },
  { prposAreaDstrcCodeNm: '자연녹지지역', cnflcAtNm: '포함' },
]);
assert.deepStrictEqual([u2.conflict, u2.touch, u2.zones, u2.greenbelt], [['소로2류(폭 8m~10m)'], ['중로1류(폭 20m~25m)'], ['자연녹지지역'], true]);
assert.strictEqual(L.landUseLine(u2), '저촉 소로2류(폭 8m~10m) · 접함 중로1류(폭 20m~25m) · 개발제한구역');

// 공시지가: 연도별 하나(같은 해 두 번이면 나중 공시), 전년 대비
const p = L.priceSeries(fx.price.indvdLandPrices.field);
assert.deepStrictEqual(p.slice(-2).map(r => [r.year, r.price, r.chg]), [[2025, 7467000, 4.4], [2026, 7908000, 5.9]]);
assert.strictEqual(new Set(p.map(r => r.year)).size, p.length);
assert.strictEqual(p[0].chg, null);
const p2 = L.priceSeries([{ stdrYear: '2024', pblntfPclnd: '100', pblntfDe: '2024-04-30' }, { stdrYear: '2024', pblntfPclnd: '120', pblntfDe: '2024-10-31' }, { stdrYear: '2026', pblntfPclnd: '150', pblntfDe: '2026-04-30' }]);
assert.deepStrictEqual(p2.map(r => [r.year, r.price, r.chg]), [[2024, 120, null], [2026, 150, null]], '하반기 공시가 나중, 해가 비면 변동률 없음');

// GIS건물: 연면적 큰 것, 코드 → 이름
const g = L.gisBldgOf(fx.bldg);
assert.deepStrictEqual([g.src, g.apr, g.totArea, g.flr, g.ugrnd, g.strct, g.purps], ['gis', '19800809', 864.66, 3, 1, '철근콘크리트구조', '제2종근린생활시설']);
assert.strictEqual(L.gisBldgOf([]), null);

// URL
assert.ok(/getLandUseAttr\?key=K.*pnu=1144012300104130005/.test(L.nedUrl('getLandUseAttr', '1144012300104130005', 'K')));
assert.ok(/data=LT_C_BLDGINFO.*POINT\(126\.9 37\.5\)/.test(L.pointUrl('LT_C_BLDGINFO', 126.9, 37.5, 'K')));
console.log('vworld_land ok');
