/*
  국토부 실거래 월 자료 브라우저 저장 (arap_rtms_cache.js) — 아파트 시점수정, 인근 신축 실거래, 연립다세대 공통 (2026-12-16)
  주변 유사 단지 찾기가 시군구 3곳 x 7년 = 255번을 매번 새로 받아 몇 분씩 걸리던 것(사용자 「너무 오래 걸린다」).
  - 계약월이 오늘보다 4개월 이상 지난 달만 저장(최근 3개월은 지연 신고, 해제가 들어오니 저장 안 함 — 앱도 매번 새로 받음)
  - 저장한 달도 30일이 지나면 다시 받음(늦은 해제, 정정 반영)
  - IndexedDB(용량 넉넉, 이 브라우저에만). 못 쓰는 환경이면 조용히 건너뜀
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
  async function get(key, ym) {
    if (!storable(ym)) return null;
    const db = await open(); if (!db) return null;
    return new Promise(res => {
      try {
        const rq = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        rq.onsuccess = () => { const v = rq.result; res(v && Date.now() - v.t < MAX_AGE ? v.items : null); };
        rq.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function put(key, ym, items) {
    if (!storable(ym)) return;
    const db = await open(); if (!db) return;
    try { db.transaction(STORE, 'readwrite').objectStore(STORE).put({ t: Date.now(), items }, key); } catch (e) {}
  }
  window.ArapRtmsCache = { get, put, storable };
})();
