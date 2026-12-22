/*
  국토부 실거래 월 자료 브라우저 저장 (arap_rtms_cache.js) — 아파트 시점수정, 인근 신축 실거래, 연립다세대 공통 (2026-12-16)
  주변 유사 단지 찾기가 시군구 3곳 x 7년 = 255번을 매번 새로 받아 몇 분씩 걸리던 것(사용자 「너무 오래 걸린다」).
  - 계약월이 오늘보다 4개월 이상 지난 달만 저장(최근 3개월은 지연 신고, 해제가 들어오니 저장 안 함 — 앱도 매번 새로 받음)
  - 저장한 달도 30일이 지나면 다시 받음(늦은 해제, 정정 반영)
  - IndexedDB(용량 넉넉, 이 브라우저에만). 못 쓰는 환경이면 조용히 건너뜀
  - 2026-12-23: 서버 무응답(「error code: 522」 같은 글)을 거래 0건으로 읽어 저장까지 하던 것 고침 → fetchPage가 정상 응답만 돌려줌.
    그 전에 저장된 빈 달(또는 1000건 단위로 끊긴 달)은 잘못 저장됐을 수 있어 다시 받음(v 2부터 믿음)
  키는 앱이 정함: '아파트|11680|202401', '연립|41131|202401', '분양권|...' 처럼 종류를 앞에.
  Copyright (c) 2026 정우진 감정평가사 (Woojin Jung, Certified Appraiser). All Rights Reserved.
*/
(function () {
  const DB = 'arap-rtms', STORE = 'months', MAX_AGE = 30 * 24 * 3600 * 1000, MIN_OLD = 4;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(res => {
      try {
        const rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
    return dbp;
  }
  const ymNow = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
  const ymOf = ym => +String(ym).slice(0, 4) * 12 + (+String(ym).slice(4, 6) - 1);
  /** 저장해도 되는 달인지(계약월이 오늘보다 4개월 이상 전) */
  const storable = ym => ymNow() - ymOf(ym) >= MIN_OLD;
  const trusted = v => v.v >= 2 || (Array.isArray(v.items) && v.items.length % 1000 !== 0); // 옛 저장분의 0건, 1000건 단위는 못 믿음
  async function get(key, ym) {
    if (!storable(ym)) return null;
    const db = await open(); if (!db) return null;
    return new Promise(res => {
      try {
        const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        rq.onsuccess = () => { const v = rq.result; res(v && Date.now() - v.t < MAX_AGE && trusted(v) ? v.items : null); };
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function put(key, ym, items) {
    if (!storable(ym)) return;
    const db = await open(); if (!db) return;
    try { db.transaction(STORE, 'readwrite').objectStore(STORE).put({ t: Date.now(), v: 2, items }, key); } catch (e) {}
  }
  /** 응답 판별: ok 정상 | rate 초당 제한 | final 다시 해도 같은 오류(키, 하루 한도, 옛 프록시) | bad 무응답, 끊김, 일시 오류 */
  function classify(t) {
    t = String(t || '');
    if (/PER_SECOND_EXCEEDS/.test(t)) return 'rate';
    if (/NOT_REGISTERED|ACCESS_DENIED|LIMITED_NUMBER|DEADLINE_HAS_EXPIRED|UNREGISTERED/.test(t) || /^\s*\{\s*"ok"\s*:\s*true/.test(t)) return 'final';
    if (/<resultCode>\s*0+\s*<\/resultCode>/.test(t) && /<totalCount>\s*\d+\s*<\/totalCount>/.test(t) && /<\/response>\s*$/.test(t)) return 'ok';
    return 'bad';
  }
  /** 실거래 한 쪽 받기. 초당 제한은 rateTries번, 무응답은 3번까지 다시. 끝내 정상 응답이 아니면 오류(0건으로 넘기지 않음) */
  async function fetchPage(getText, url, rateTries, wait) {
    wait = wait || (ms => new Promise(r => setTimeout(r, ms)));
    let rate = 0, bad = 0;
    for (;;) {
      let t = '', fail = null;
      try { t = await getText(url); } catch (e) { fail = e; }
      const k = fail ? 'bad' : classify(t);
      if (k === 'ok' || k === 'final') return t;
      if (k === 'rate') { if (++rate >= (rateTries || 8)) throw new Error('실거래 서버가 바빠 응답하지 않았어요(초당 호출 제한).'); await wait(Math.min(6000, 1000 + rate * 800) + Math.random() * 600); continue; }
      if (++bad >= 3) {
        if (/^\s*\{/.test(t) || /<errMsg>/.test(t) || /<resultCode>\s*0*[1-9]/.test(t)) return t; // 오류 내용이 있는 응답은 화면이 풀어서 알림
        const code = (String(t).match(/error code:\s*(\d+)/) || [])[1];
        throw new Error('실거래 서버가 응답하지 않았어요' + (code ? '(' + code + ')' : '') + '.');
      }
      await wait(bad * 1500 + Math.random() * 500);
    }
  }
  window.ArapRtmsCache = { get, put, storable, classify, fetchPage };
})();
