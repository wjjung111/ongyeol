/* 인근 연립다세대 실거래 엔진 (villa_nearby.html)
 * 연립, 다세대는 한 건물 세대가 적어 같은 건물 사례가 드묾 → 반경 안 비슷한 건물(사용승인, 전용, 대지권)의 거래를 모아
 * 지도에 말풍선으로 뿌리고(위치도처럼 항목 고르기, 겹치지 않게 자동 배치, 끌어서 옮기기) 시점수정해 본건 면적으로 환산.
 * 화면과 분리한 순수 계산부. 브라우저 window.ArapVillaNearby, Node module.exports. 검증: tests/villa_nearby.cjs
 *  - 실거래 = 국토부 연립다세대 매매(RTMSDataSvcRHTrade, 프록시 /rtms svc=rh, 6판). 지번, 건물명, 전용, 대지권, 층, 건축년도 공개(동, 호 비공개)
 *  - 건물 = 시군구 + 법정동 + 지번 하나(한 필지에 가동, 나동이 있어도 한 건물로 봄)
 *  - 시점수정 = 부동산원 월간 연립다세대 매매가격지수. 시군구 지수가 없어 권역 → 시도 → 전국 순.
 *    권역은 같은 달 아파트 지수 지역 트리(서울>강북지역>도심권>종로구, 경기>경부1권>성남시…)에서 그 구가 속한 권역을 찾음.
 *    아파트 표에 없는 군(가평, 양평, 연천)만 아래 EXTRA_REGION(추정)
 *  - 신축 첫 거래(계약연도 - 건축년도 1년 이내)는 분양업자 첫 매도라 부풀려진 경우가 많아 표시(newSale)
 */
(function (g) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const num = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : null; };
  const int = v => { const x = parseInt(String(v == null ? '' : v).replace(/,/g, ''), 10); return isFinite(x) ? x : 0; };
  const txt = v => String(v == null ? '' : v).trim();

  /** 부동산원 아파트 지역 트리에 없는 시군(추정 권역) */
  const EXTRA_REGION = { '가평군': '동부1권', '양평군': '동부2권', '연천군': '경원권' };

  /**
   * 연립다세대 실거래 item 목록 → 건물 묶음
   * lists = [{code, items}], p = {area, tol, yearFrom, yearTo, from, to} (yearFrom/To 비우면 건축년도 조건 없음, tol 비우면 면적 조건 없음)
   * 반환 [{id, code, umd, jibun, name, type, built, allN, trades[{date, price, area, land, floor, built, direct, cancelled, newSale}]}]
   */
  function collect(lists, p) {
    const groups = new Map(), allN = new Map();
    for (const { code, items } of lists) {
      for (const r of items || []) {
        const y = int(r.dealYear), mo = int(r.dealMonth), d = int(r.dealDay);
        const price = int(r.dealAmount) * 10000, area = num(r.excluUseAr);
        if (!y || !mo || !d || !price || area == null) continue;
        const date = `${y}-${pad(mo)}-${pad(d)}`;
        if (date < p.from || date > p.to) continue;
        const umd = txt(r.umdNm), jibun = txt(r.jibun);
        if (!jibun) continue; // 지번 없는 거래는 위치를 못 찾음
        const id = [code, umd, jibun].join('|');
        allN.set(id, (allN.get(id) || 0) + 1);
        const built = int(r.buildYear) || null;
        if (p.yearFrom && built && built < p.yearFrom) continue;
        if (p.yearTo && built && built > p.yearTo) continue;
        if (p.tol != null && p.area && Math.abs(area - p.area) > p.tol + 1e-9) continue;
        if (!groups.has(id)) groups.set(id, { id, code, umd, jibun, name: '', type: '', built: null, trades: [] });
        const grp = groups.get(id);
        grp.name = grp.name || txt(r.mhouseNm).replace(/^\([^)]*\)$/, ''); // 이름 없는 건물은 '(117-1)'처럼 지번이 괄호로 옴 grp.type = grp.type || txt(r.houseType); grp.built = grp.built || built;
        grp.trades.push({
          date, price, area,
          land: num(r.landAr),
          floor: /^-?\d+$/.test(txt(r.floor)) ? +txt(r.floor) : null,
          built,
          direct: txt(r.dealingGbn) === '직거래',
          cancelled: txt(r.cdealType).toUpperCase() === 'O',
          newSale: !!(built && y - built <= 1),
        });
      }
    }
    const out = [...groups.values()];
    for (const c of out) { c.allN = allN.get(c.id) || 0; c.trades.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); }
    return out;
  }

  /** 'YYYYMMDD' → 'YYYY.MM.DD' (빈 값이면 '') */
  const aprText = v => { const s = txt(v); return /^\d{8}$/.test(s) ? s.slice(0, 4) + '.' + s.slice(4, 6) + '.' + s.slice(6) : ''; };

  /**
   * 건축물대장 표제부(titles) + 총괄표제부(recap) → 건물 요약
   * 주건축물만(부속 창고, 경비실 제외). 여러 동이면 면적, 세대, 승강기, 주차는 합, 층은 최고, 사용승인은 가장 이른 날.
   */
  function bldSummary(titles, recap) {
    const all = titles || [];
    let rows = all.filter(t => !/부속/.test(txt(t.mainAtchGbCdNm)));
    if (!rows.length) rows = all;
    if (!rows.length && !(recap || []).length) return null;
    const sum = k => rows.reduce((s, t) => s + (num(t[k]) || 0), 0);
    const max = k => rows.reduce((m, t) => Math.max(m, int(t[k])), 0);
    const first = k => { for (const t of rows) { const v = txt(t[k]); if (v) return v; } return ''; };
    const aprs = rows.map(t => txt(t.useAprDay)).filter(v => /^\d{8}$/.test(v)).sort();
    const rc = (recap || [])[0] || {};
    const hh = int(rc.hhldCnt) || rows.reduce((s, t) => s + int(t.hhldCnt), 0);
    const ho = int(rc.hoCnt) || rows.reduce((s, t) => s + int(t.hoCnt), 0);
    const park = ['indrAutoUtcnt', 'oudrAutoUtcnt', 'indrMechUtcnt', 'oudrMechUtcnt'].reduce((s, k) => s + (int(rc[k]) || rows.reduce((a, t) => a + int(t[k]), 0)), 0);
    const tot = num(rc.totArea) || sum('totArea');
    const plat = num(rc.platArea) || rows.reduce((m, t) => Math.max(m, num(t.platArea) || 0), 0);
    return {
      name: first('bldNm') || txt(rc.bldNm),
      apr: aprs[0] || txt(rc.useAprDay) || '',
      totArea: tot || null,
      platArea: plat || null,
      hhld: hh || ho || null,
      flr: max('grndFlrCnt') || null,
      ugrnd: max('ugrndFlrCnt') || 0,
      strct: first('strctCdNm'),
      purps: first('etcPurps') || first('mainPurpsCdNm'),
      elev: rows.reduce((s, t) => s + int(t.rideUseElvtCnt) + int(t.emgenUseElvtCnt), 0),
      park: park || 0,
      vlRat: num(rc.vlRat) || num(first('vlRat')) || null,
      dongs: int(rc.mainBldCnt) || rows.length || null, // 단지 동 수(총괄표제부 주건축물수, 없으면 주건축물 표제부 수)
    };
  }

  /**
   * 연립다세대 지수 지역 순서 [{cls, path}]: 권역 → 시도 → 전국
   * aptList = 같은 달 아파트 지수 지역 [{cls, path}] (구 → 권역 찾기용), villaList = 연립다세대 지수 지역
   */
  function villaChain(sidoShort, sggName, aptList, villaList) {
    const s = txt(sidoShort), parts = txt(sggName).split(/\s+/).filter(Boolean), leaf = parts[parts.length - 1] || '', city = parts[0] || '';
    const segs = p => String(p || '').split('>');
    const rootOk = p => { const x = segs(p); return x[0] === s || (x[0] === '전남광주' && x[1] === s); };
    const chain = [], add = c => { if (c && !chain.includes(c)) chain.push(c); };
    // 1) 아파트 트리에서 이 구(또는 시)가 속한 권역 경로
    let regionPath = null;
    const hit = (aptList || []).find(c => rootOk(c.path) && parts.length >= 2 && c.path.endsWith('>' + city + '>' + leaf))
      || (aptList || []).find(c => rootOk(c.path) && segs(c.path).length > 1 && segs(c.path).slice(-1)[0] === leaf)
      || (aptList || []).find(c => rootOk(c.path) && segs(c.path).length > 1 && segs(c.path).slice(-1)[0] === city);
    if (hit) {
      const x = segs(hit.path);
      // 연립 트리에 있는 가장 깊은 조상 (서울>강북지역>도심권, 경기>경부1권, 부산>중부산권)
      for (let k = x.length - 1; k >= 1 && !regionPath; k--) {
        const pth = x.slice(0, k).join('>');
        if ((villaList || []).some(c => c.path === pth)) regionPath = pth;
      }
    }
    if (!regionPath && EXTRA_REGION[leaf] && s === '경기') regionPath = '경기>' + EXTRA_REGION[leaf];
    if (regionPath) {
      // 권역 → 상위(서울>강북지역) 순
      const x = segs(regionPath);
      for (let k = x.length; k >= 2; k--) add((villaList || []).find(c => c.path === x.slice(0, k).join('>')));
    }
    add((villaList || []).find(c => c.path === s || c.path === '전남광주>' + s));
    add((villaList || []).find(c => c.path === '전국'));
    return chain;
  }

  /** 시점수정 (아파트 인근 신축 arap_apt_nearby.js timeAdjust와 같은 규칙) */
  function timeAdjust(t, chain, baseYm, idx, subjectArea) {
    const m = (+t.date.slice(0, 4)) * 12 + (+t.date.slice(5, 7)) - 2; // 거래시점의 전월
    const ym = Math.floor(m / 12) + String(m % 12 + 1).padStart(2, '0');
    t.ratio = null; t.iCon = null; t.iBase = null; t.idxNote = ''; t.idxName = '';
    if (ym > baseYm) { t.ratio = 1; t.idxNote = '기준월 이후 계약, 보정 없음'; }
    else {
      for (const c of chain || []) {
        const a = idx(c.cls, ym), b = idx(c.cls, baseYm);
        if (a && b) { t.ratio = b / a; t.iCon = a; t.iBase = b; t.idxName = c.path.split('>').slice(-1)[0]; if (c !== chain[0]) t.idxNote = '지수 ' + t.idxName + ' 사용'; break; }
      }
      if (t.ratio == null) t.idxNote = '지수 없음';
    }
    t.adj = t.ratio != null ? t.price * t.ratio : null;
    t.unit = t.adj != null ? t.adj / t.area : null;
    t.sp = t.unit != null && subjectArea ? t.unit * subjectArea : null;
    return t;
  }

  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return !n ? null : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  function stat(vals) { const v = vals.filter(x => x != null && isFinite(x)); return v.length ? { n: v.length, min: Math.min(...v), mid: median(v), max: Math.max(...v) } : { n: 0, min: null, mid: null, max: null }; }

  /* ── 말풍선 항목 ── 위치도(p9v3xk2m) 말풍선처럼 고르기. [키, 이름, 기본 켜짐] */
  const LAB_FIELDS = [
    ['name', '건물명', 1], ['jibun', '동 지번', 0], ['dist', '거리', 0],
    ['apr', '사용승인일', 1], ['totArea', '연면적', 0], ['platArea', '대지면적', 0], ['hhld', '단지규모(세대·동)', 1],
    ['flr', '층수', 0], ['strct', '구조', 0], ['purps', '용도', 0], ['elev', '승강기', 0], ['park', '주차', 0], ['vlRat', '용적률', 0],
    ['zone', '용도지역', 0], ['luse', '이용상황', 0], ['road', '도로접면', 0], ['jiga', '공시지가', 0],
    ['n', '거래 건수', 0], ['last', '거래 내역', 1], ['area', '거래 전용면적', 0], ['land', '거래 대지권', 0],
    ['unit', '시점수정 ㎡단가 범위', 0], ['sp', '기준시점 거래가격', 0],
  ];
  const DEFAULT_LAB = LAB_FIELDS.filter(f => f[2]).map(f => f[0]);
  const won = v => Math.round(v).toLocaleString('ko-KR');
  const eokMan = v => { if (v == null) return ''; const m = Math.round(v / 1e4), e = Math.floor(m / 1e4), r = m % 1e4; return (e ? e + '억' : '') + (r ? (e ? ' ' : '') + r.toLocaleString('ko-KR') + '만' : (e ? '' : '0')); };
  const rng = (a, b, f) => a == null ? '' : (Math.abs(a - b) < 1e-9 ? f(a) : f(a) + '~' + f(b));
  const m2 = v => (Math.round(v * 100) / 100).toLocaleString('ko-KR') + '㎡';

  /**
   * 말풍선 줄 목록. b = {name, umd, jibun, dist, info(bldSummary), land(ArapVworldLand.charOf), trades(집계 거래), subject(본건이면 true)}
   * 첫 줄(제목)은 건물명(없으면 지번), 나머지는 sel 순서가 아니라 LAB_FIELDS 순서
   */
  function labelLines(b, sel) {
    const S = new Set(sel || DEFAULT_LAB), f = b.info || {}, ld = b.land || {}, tr = b.trades || [], out = [];
    let rows = null;
    const title = b.subject ? '본건' + (f.name ? ' ' + f.name : '') : (b.name || f.name || (b.umd + ' ' + b.jibun));
    const last = tr[0], st = stat(tr.map(t => t.unit)), sp = stat(tr.map(t => t.sp));
    const area = stat(tr.map(t => t.area)), land = stat(tr.map(t => t.land));
    for (const [k] of LAB_FIELDS) {
      if (!S.has(k) || k === 'name') continue;
      let v = '';
      if (k === 'jibun') v = (b.umd || '') + ' ' + (b.jibun || '');
      else if (k === 'dist') v = b.subject || b.dist == null ? '' : (b.dist >= 1000 ? (b.dist / 1000).toFixed(2) + 'km' : b.dist + 'm');
      else if (k === 'apr') v = f.apr ? '사용승인 ' + aprText(f.apr) : (b.built ? '건축 ' + b.built + '년' : '');
      else if (k === 'totArea') v = f.totArea ? '연면적 ' + m2(f.totArea) : '';
      else if (k === 'platArea') v = f.platArea ? '대지 ' + m2(f.platArea) : '';
      else if (k === 'hhld') v = [f.hhld ? f.hhld + '세대' : '', f.dongs ? f.dongs + '개동' : ''].filter(Boolean).join(' · ');
      else if (k === 'flr') v = f.flr ? (f.ugrnd ? 'B' + f.ugrnd + '/' : '') + f.flr + '층' : '';
      else if (k === 'strct') v = f.strct || '';
      else if (k === 'purps') v = f.purps || '';
      else if (k === 'elev') v = f.hhld || f.flr ? '승강기 ' + (f.elev ? f.elev + '대' : '없음') : '';
      else if (k === 'park') v = f.hhld || f.flr ? '주차 ' + (f.park || 0) + '대' : '';
      else if (k === 'vlRat') v = f.vlRat ? '용적률 ' + (Math.round(f.vlRat * 10) / 10) + '%' : '';
      else if (k === 'zone') v = ld.zone ? ld.zone.replace(/일반주거지역/, '일주').replace(/전용주거지역/, '전주').replace(/준주거지역/, '준주거') : '';
      else if (k === 'luse') v = ld.use || '';
      else if (k === 'road') v = ld.road || '';
      else if (k === 'jiga') v = ld.price ? '공시 ' + won(ld.price / 1e4) + '만/㎡' : '';
      else if (k === 'last') { rows = tradeRows(tr); continue; }
      else if (b.subject) v = '';
      else if (k === 'n') v = tr.length ? '거래 ' + tr.length + '건' : '';
      else if (k === 'area') v = area.n ? '전용 ' + rng(area.min, area.max, m2) : '';
      else if (k === 'land') v = land.n ? '대지권 ' + rng(land.min, land.max, m2) : '';
      else if (k === 'unit') v = st.n ? '㎡당 ' + (st.n > 1 ? rng(st.min, st.max, x => won(x / 1e4)) : won(st.mid / 1e4)) + '만' : '';
      else if (k === 'sp') v = sp.n ? '본건환산 ' + eokMan(sp.mid) : '';
      if (v) out.push(v);
    }
    return rows ? { title, lines: out, rows } : { title, lines: out };
  }

  /* 말풍선 거래 표: 거래 한 건씩 계약시점 / 층 / 전용 / 거래가 / ㎡단가(거래가 ÷ 전용, 원 미만 버림 = 카파와 같음, 시점수정 전). 본건 건물 거래도. 최근순 최대 TRADE_MAX건, 넘치면 more */
  const TRADE_MAX = 5;
  function tradeRows(tr) {
    if (!tr.length) return null;
    const list = tr.slice(0, TRADE_MAX).map(t => [t.date.slice(2).replace(/-/g, '.'), t.floor != null ? t.floor + '층' : '', t.area.toFixed(2) + '㎡', eokMan(t.price), Math.floor(t.price / t.area).toLocaleString('ko-KR')]);
    return { head: ['계약시점', '층', '전용', '거래가', '㎡단가(원)'], list, more: Math.max(0, tr.length - TRADE_MAX) };
  }

  /**
   * 말풍선 자동 배치(겹치지 않게). pts = [{x, y, w, h, fixed?: {dx, dy}}] (화면 픽셀, 점 = 핀 위치, w/h = 말풍선 크기)
   * 반환 [{dx, dy}] = 말풍선 왼쪽 위 모서리의 핀 기준 위치. 고정(끌어서 옮긴 것)은 그대로 두고 먼저 자리 차지.
   * 나머지는 위에서부터, 핀 둘레 8방향 x 거리 4단계 중 다른 말풍선, 핀과 안 겹치는 첫 자리(없으면 가장 덜 겹치는 자리)
   */
  function placeLabels(pts, opt) {
    const o = Object.assign({ gap: 14, dot: 11, pad: 3, rounds: 3 }, opt || {});
    const out = new Array(pts.length), boxes = new Array(pts.length);
    const dots = pts.map(p => ({ l: p.x - o.dot, t: p.y - o.dot, r: p.x + o.dot, b: p.y + o.dot }));
    const ov = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l) + o.pad) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t) + o.pad);
    const boxAt = (p, dx, dy) => ({ l: p.x + dx, t: p.y + dy, r: p.x + dx + p.w, b: p.y + dy + p.h });
    // 후보: 핀 둘레 16방향 x 거리 8단계(가까운 것부터). 말풍선 중심이 그 방향에 오도록
    const cands = p => {
      const c = [];
      for (const s of [1, 2, 3.2, 4.6, 6.5, 9, 12.5, 17]) for (let k = 0; k < 16; k++) {
        const th = k * Math.PI / 8, ex = Math.cos(th), ey = Math.sin(th);
        const cx = ex * (p.w / 2 + o.gap * s), cy = ey * (p.h / 2 + o.gap * s);
        c.push([cx - p.w / 2, cy - p.h / 2, s]);
      }
      return c;
    };
    const costAt = (i, dx, dy, s) => {
      const p = pts[i], bx = boxAt(p, dx, dy);
      let cost = 0;
      boxes.forEach((b, j) => { if (b && j !== i) cost += ov(bx, b) * 4; });
      dots.forEach((d, j) => { cost += ov(bx, d) * (j === i ? 10 : 2); });
      return cost + s * 3; // 겹치지 않으면 가까운 자리
    };
    const place = i => {
      const p = pts[i];
      let best = null, bestCost = Infinity;
      for (const [dx, dy, s] of cands(p)) {
        const c = costAt(i, dx, dy, s);
        if (c < bestCost) { bestCost = c; best = [dx, dy]; }
      }
      out[i] = { dx: Math.round(best[0]), dy: Math.round(best[1]) };
      boxes[i] = boxAt(p, best[0], best[1]);
    };
    pts.forEach((p, i) => { if (p.fixed) { out[i] = { dx: p.fixed.dx, dy: p.fixed.dy, fixed: true }; boxes[i] = boxAt(p, p.fixed.dx, p.fixed.dy); } });
    // 빽빽한 곳(주변 핀이 많은 것)부터 자리 잡기
    const near = i => pts.reduce((n, q) => n + (Math.hypot(q.x - pts[i].x, q.y - pts[i].y) < 200 ? 1 : 0), 0);
    const order = pts.map((p, i) => i).filter(i => !pts[i].fixed).sort((a, b) => near(b) - near(a) || pts[a].y - pts[b].y);
    for (const i of order) place(i);
    // 아직 겹친 말풍선은 다른 것들을 둔 채 다시 놓기(몇 번)
    for (let r = 0; r < o.rounds; r++) {
      let moved = 0;
      for (const i of order) {
        const hitAny = boxes.some((b, j) => j !== i && b && ov(boxes[i], b) > o.pad * o.pad);
        if (!hitAny) continue;
        const before = out[i]; boxes[i] = null; place(i);
        if (out[i].dx !== before.dx || out[i].dy !== before.dy) moved++;
      }
      if (!moved) break;
    }
    return out;
  }

  /**
   * 본건과 비슷한 순 점수(작을수록 비슷): 사용승인 연도 차 / 5 + 전용 중간 차(㎡) / 10 + 거리(m) / 500.
   * b = {dist, built, info, trades}, subj = {yr, area}. 연도를 모르면 연도 항은 1(보통 차이로 봄)
   */
  function similarity(b, subj) {
    const f = b.info || {}, y = f.apr ? +String(f.apr).slice(0, 4) : (b.built || null);
    const a = median((b.trades || []).map(t => t.area).filter(x => x != null));
    const yt = subj && subj.yr && y ? Math.abs(y - subj.yr) / 5 : 1;
    const at = subj && subj.area && a != null ? Math.abs(a - subj.area) / 10 : 1;
    return yt + at + (b.dist || 0) / 500;
  }

  /** 지시선 끝점: 핀(0,0)에서 말풍선 사각형(dx, dy, w, h) 가장 가까운 점 */
  function leaderEnd(dx, dy, w, h) {
    return { x: Math.max(dx, Math.min(0, dx + w)), y: Math.max(dy, Math.min(0, dy + h)) };
  }

  const api = { EXTRA_REGION, LAB_FIELDS, DEFAULT_LAB, similarity, collect, bldSummary, aprText, villaChain, timeAdjust, stat, median, labelLines, placeLabels, leaderEnd, eokMan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.ArapVillaNearby = api;
})(typeof window !== 'undefined' ? window : globalThis);
