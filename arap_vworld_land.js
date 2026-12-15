/*
 * Ongyeol — 브이월드 토지 자료 공통 모듈 (window.ArapVworldLand)
 *
 * 한 필지(PNU)의 토지 자료를 브이월드 API로 받아 화면용으로 정리한다. 키는 페이지가 넘긴다(브이월드 키 하나로 전부).
 *   1) 토지특성(ned getLandCharacteristics) — 지목, 면적, 용도지역, 이용상황, 도로접면, 형상, 지세, 공시지가 → charOf
 *   2) 토지이용계획(ned getLandUseAttr) — 용도지역·지구·구역, 도시계획시설(도로 등) 포함/저촉/접함, 개발제한구역 → landUseOf
 *   3) 개별공시지가(ned getIndvdLandPriceAttr) — 연도별 ㎡당 가격과 전년 대비 → priceSeries
 *   4) GIS건물통합정보(data LT_C_BLDGINFO, 좌표 한 점) — 건축물대장이 안 잡히는 건물 보완 → gisBldgOf
 * 순수 함수(charOf, landUseOf, priceSeries, gisBldgOf)는 tests/vworld_land.cjs.
 * 받아 오기(fetchLand)는 페이지의 호출 함수(get)를 받아 쓴다 — 페이지마다 fetch/JSONP 방식이 달라서.
 * Copyright (c) 2026 정우진 감정평가사. All Rights Reserved.
 */
(function (root) {
  'use strict';
  const VW = 'https://api.vworld.kr';
  const s = v => (v == null ? '' : String(v).trim());
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : null; };
  const fieldsOf = (d, key) => { const f = d && d[key] && d[key].field; return f ? (Array.isArray(f) ? f : [f]) : []; };

  /* ── URL ── */
  const domainQ = () => { try { return '&domain=' + encodeURIComponent(root.location.origin); } catch (e) { return ''; } };
  function nedUrl(op, pnu, key, extra) {
    return VW + '/ned/data/' + op + '?key=' + key + domainQ() + '&pnu=' + pnu + '&format=json&numOfRows=100&pageNo=1' + (extra || '');
  }
  function pointUrl(layer, x, y, key) {
    return VW + '/req/data?service=data&request=GetFeature&data=' + layer + '&key=' + key + domainQ()
      + '&format=json&size=20&geometry=false&attribute=true&crs=EPSG:4326&geomFilter=POINT(' + x + ' ' + y + ')';
  }

  /* ── 1) 토지특성: 가장 최근 연도 기록 하나 ── */
  function charOf(fields) {
    if (!fields || !fields.length) return null;
    const c = fields.slice().sort((a, b) => (s(a.stdrYear) + s(a.stdrMt)).localeCompare(s(b.stdrYear) + s(b.stdrMt)) || s(a.lastUpdtDt).localeCompare(s(b.lastUpdtDt))).pop();
    const z2 = s(c.prposArea2Nm);
    return {
      year: num(c.stdrYear), jimok: s(c.lndcgrCodeNm), area: num(c.lndpclAr),
      zone: s(c.prposArea1Nm) + (z2 && z2 !== '지정되지않음' ? ', ' + z2 : ''),
      use: s(c.ladUseSittnNm), road: s(c.roadSideCodeNm), shape: s(c.tpgrphFrmCodeNm), height: s(c.tpgrphHgCodeNm),
      price: num(c.pblntfPclnd),
    };
  }

  /* ── 2) 토지이용계획: 포함/저촉/접함으로 나누고 같은 이름은 한 번만 ──
   * 반환 {zones: [용도지역], incl: [그 밖 포함 지역·지구·구역], conflict: [저촉], touch: [접함], greenbelt: bool, permit: bool(토지거래허가)} */
  const ZONE_RE = /(주거|상업|공업|녹지|관리|농림|자연환경보전)지역$/;
  function landUseOf(fields) {
    const out = { zones: [], incl: [], conflict: [], touch: [], greenbelt: false, permit: false };
    const add = (arr, v) => { if (v && !arr.includes(v)) arr.push(v); };
    for (const f of fields || []) {
      const nm = s(f.prposAreaDstrcCodeNm), kind = s(f.cnflcAtNm) || ({ 1: '포함', 2: '저촉', 3: '접함' })[s(f.cnflcAt)] || '포함';
      if (!nm) continue;
      if (/개발제한구역/.test(nm)) out.greenbelt = true;
      if (/토지거래계약에관한허가구역|토지거래허가/.test(nm)) out.permit = true;
      if (kind === '저촉') add(out.conflict, nm);
      else if (kind === '접함') add(out.touch, nm);
      else if (ZONE_RE.test(nm)) add(out.zones, nm);
      else add(out.incl, nm);
    }
    return out;
  }
  /** 한 줄 요약: "저촉 소로3류(폭 8m~10m) · 접함 … · 개발제한구역" (없으면 '저촉·접함 없음') */
  function landUseLine(u) {
    if (!u) return '';
    const p = [];
    if (u.conflict.length) p.push('저촉 ' + u.conflict.join(', '));
    if (u.touch.length) p.push('접함 ' + u.touch.join(', '));
    if (u.greenbelt && !u.conflict.concat(u.touch).some(x => /개발제한/.test(x))) p.push('개발제한구역');
    return p.length ? p.join(' · ') : '저촉·접함 없음';
  }

  /* ── 3) 개별공시지가: 연도별 하나(같은 해 여러 번이면 마지막 공시), 오래된 순, 전년 대비 % ── */
  function priceSeries(fields) {
    const by = {};
    for (const f of fields || []) {
      const y = num(f.stdrYear), p = num(f.pblntfPclnd);
      if (!y || !p) continue;
      const key = s(f.pblntfDe) + s(f.stdrMt);
      if (!by[y] || key >= by[y].key) by[y] = { year: y, price: p, date: s(f.pblntfDe), key };
    }
    const out = Object.values(by).sort((a, b) => a.year - b.year).map(({ year, price, date }) => ({ year, price, date }));
    out.forEach((r, i) => { const pv = out[i - 1]; r.chg = pv && pv.year === r.year - 1 ? Math.round((r.price / pv.price - 1) * 1000) / 10 : null; });
    return out;
  }

  /* ── 4) GIS건물통합정보: 한 점에 걸린 건물들 → bldSummary와 같은 모양(주된 건물 = 연면적 큰 것) ── */
  const USE = { '01000': '단독주택', '02000': '공동주택', '03000': '제1종근린생활시설', '04000': '제2종근린생활시설', '05000': '문화및집회시설',
    '06000': '종교시설', '07000': '판매시설', '08000': '운수시설', '09000': '의료시설', '10000': '교육연구시설', '11000': '노유자시설',
    '14000': '업무시설', '15000': '숙박시설', '17000': '공장', '18000': '창고시설', '20000': '자동차관련시설' };
  const STRCT = { '11': '벽돌구조', '12': '블록구조', '13': '석구조', '19': '기타조적구조', '21': '철근콘크리트구조', '22': '프리캐스트콘크리트구조',
    '29': '기타콘크리트구조', '31': '철골구조', '32': '경량철골구조', '33': '강파이프구조', '39': '기타강구조', '41': '철골철근콘크리트구조', '42': '철골콘크리트구조',
    '49': '기타철골철근콘크리트구조', '51': '일반목구조', '52': '통나무구조', '99': '기타구조' };
  function gisBldgOf(features) {
    const ps = (features || []).map(f => f.properties || f).filter(p => num(p.totalarea));
    if (!ps.length) return null;
    const m = ps.slice().sort((a, b) => num(b.totalarea) - num(a.totalarea))[0];
    const apr = s(m.useapr_day).replace(/\D/g, '');
    return {
      src: 'gis', name: s(m.bld_nm), apr: apr.length === 8 ? apr : '', totArea: num(m.totalarea), platArea: num(m.platarea) || null,
      flr: num(m.grnd_flr) || null, ugrnd: num(m.ugrnd_flr) || 0, strct: STRCT[s(m.strct_cd)] || '', purps: USE[s(m.usability)] || '',
      vlRat: num(m.vl_rat) || null, hhld: null, elev: null, park: null,
    };
  }

  /* ── 받아 오기: get(url) → Promise<json> (페이지가 넘김) ──
   * what = {char, use, price} 고른 것만. 실패한 항목은 null(화면은 빈칸) */
  async function fetchLand(pnu, key, get, what) {
    const W = Object.assign({ char: true, use: true, price: true }, what || {});
    const one = (on, op, k, fn) => on ? get(nedUrl(op, pnu, key)).then(d => fn(fieldsOf(d, k)), () => null) : Promise.resolve(null);
    const [char, use, price] = await Promise.all([
      one(W.char, 'getLandCharacteristics', 'landCharacteristicss', charOf),
      one(W.use, 'getLandUseAttr', 'landUses', landUseOf),
      one(W.price, 'getIndvdLandPriceAttr', 'indvdLandPrices', priceSeries),
    ]);
    return { char, use, price };
  }
  async function fetchGisBldg(x, y, key, get) {
    try {
      const d = await get(pointUrl('LT_C_BLDGINFO', x, y, key));
      const r = d && d.response;
      return r && r.status === 'OK' ? gisBldgOf(r.result.featureCollection.features) : null;
    } catch (e) { return null; }
  }

  const api = { nedUrl, pointUrl, charOf, landUseOf, landUseLine, priceSeries, gisBldgOf, fetchLand, fetchGisBldg };
  root.ArapVworldLand = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
