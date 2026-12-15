/*
 * Ongyeol — 토지이음 토지이용계획 자동 가져오기 (window.ArapEum, 2026-12-15)
 *
 * 집건(s3r86w8a.html 단일·여러 호수)과 토건(토지건물.html 요항표 4번 칸)의 「토지이용계획」 붙여넣기 칸을 채운다.
 *   지번 주소 → 브이월드 지번 검색으로 PNU → 온결 프록시 /eum?pnu= (8판, 토지이음 「지역지구등 지정여부」 세 칸)
 *   → 토지이음 화면에서 복사한 글과 같은 모양(text). 앱의 토이계 정리 함수(cleanToice)가 그대로 받는다.
 * 이미 글이 있는 칸은 덮지 않는다(fill의 force가 false면). 실패한 필지는 이유만 돌려주고 칸은 그대로.
 *
 * ArapEum.fetchText(address) → Promise<{pnu, addr, text}>   address 예: '서울특별시 마포구 망원동 413-5'
 * ArapEum.fill(parcels, raws, {force}) → Promise<{raws, done:[jibun], fail:[{jibun, why}]}>
 *   parcels = [{jibun, address, pnu?}] (pnu가 있으면 검색 없이 바로) (ArapJiphapParcels 또는 토건 필지 목록), raws = {지번: 글}
 * Copyright (c) 2026 정우진 감정평가사. All Rights Reserved.
 */
(function (root) {
  'use strict';
  var PROXY = 'https://ongyeol-proxy.woojin-apr.workers.dev';
  var KEY_STORAGE = 'exact-vworld-key', DEFAULT_VKEY = '8D5CB15B-426D-3015-9680-618B587ACBCB';
  function vkey() { try { return root.localStorage.getItem(KEY_STORAGE) || DEFAULT_VKEY; } catch (e) { return DEFAULT_VKEY; } }
  function txt(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  // 지번 비교용: 「산 12-3」「산12-3번지」 → 「산12-3」
  function normJb(s) { return txt(s).replace(/번지$/, '').replace(/^산\s*/, '산').replace(/\s/g, ''); }
  // 주소 끝의 지번과 그 앞 동·리
  function split(address) {
    var m = txt(address).match(/^(.*?)\s*((?:산\s*)?\d+(?:-\d+)?)\s*(?:번지)?$/);
    return m ? { pre: m[1], jibun: normJb(m[2]), dong: (m[1].match(/([가-힣0-9]+[동읍면리가])$/) || [])[1] || '' } : null;
  }

  function jsonp(url) {
    return new Promise(function (res, rej) {
      var cb = '__arapeum' + Math.floor(Math.random() * 1e9), sc = root.document.createElement('script'), done = false;
      function cl() { try { delete root[cb]; } catch (e) { root[cb] = undefined; } sc.remove(); }
      root[cb] = function (d) { done = true; cl(); res(d); };
      sc.onerror = function () { if (!done) { cl(); rej(new Error('브이월드 호출 실패')); } };
      setTimeout(function () { if (!done) { cl(); rej(new Error('브이월드 시간초과')); } }, 9000);
      sc.src = url + '&callback=' + cb; root.document.head.appendChild(sc);
    });
  }

  /** 검색 결과 중 동·지번이 맞는 필지 하나 (없으면 null). items = 브이월드 search 결과 */
  function pickParcel(items, address) {
    var want = split(address);
    if (!want) return null;
    var hit = null;
    (items || []).forEach(function (it) {
      if (hit) return;
      var id = String(it && it.id || ''), a = txt(it && it.address && it.address.parcel);
      if (!/^\d{19}$/.test(id)) return;
      var got = split(a);
      if (!got || got.jibun !== want.jibun) return;
      if (want.dong && got.dong && got.dong !== want.dong) return;
      // 산 여부는 PNU 11번째 자리(2 = 산)로도 맞춰 본다
      if (/^산/.test(want.jibun) !== (id.charAt(10) === '2')) return;
      hit = { pnu: id, addr: a };
    });
    return hit;
  }

  function fetchText(address) {
    var q = txt(address);
    if (!split(q)) return Promise.reject(new Error('지번이 없는 주소'));
    var url = 'https://api.vworld.kr/req/search?service=search&request=search&version=2.0&size=10&page=1&query=' + encodeURIComponent(q)
      + '&type=address&category=parcel&format=json&errorformat=json&key=' + vkey();
    return jsonp(url).then(function (d) {
      var r = d && d.response, items = r && r.status === 'OK' && r.result && r.result.items || [];
      var hit = pickParcel(items, q);
      if (!hit) throw new Error('필지를 못 찾음');
      return fetchByPnu(hit.pnu).then(function (r) { r.addr = hit.addr; return r; });
    });
  }
  function fetchByPnu(pnu) {
    if (!/^\d{19}$/.test(String(pnu || ''))) return Promise.reject(new Error('필지번호 없음'));
    return fetch(PROXY + '/eum?pnu=' + pnu, { cache: 'no-store' }).then(function (x) { return x.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error(j && j.error ? j.error : '토지이음 응답 없음');
      if (!txt(j.kuk) && !txt(j.other) && !txt(j.sihang)) throw new Error('토지이음에 지정 내용이 없음');
      return { pnu: pnu, text: j.text };
    }, function () { throw new Error('프록시 연결 실패'); });
  }

  function fill(parcels, raws, opt) {
    var force = !!(opt && opt.force), out = Object.assign({}, raws || {}), done = [], fail = [];
    var list = (parcels || []).filter(function (p) { return p && p.jibun; });
    return Promise.all(list.map(function (p) {
      if (!force && txt(out[p.jibun])) return null;
      return (/^\d{19}$/.test(String(p.pnu || '')) ? fetchByPnu(p.pnu) : fetchText(p.address || p.jibun)).then(function (r) { out[p.jibun] = r.text; done.push(p.jibun); },
        function (e) { fail.push({ jibun: p.jibun, why: e && e.message || String(e) }); });
    })).then(function () { return { raws: out, done: done, fail: fail }; });
  }

  /** 결과 한 줄: '2필지 가져옴, 1필지 실패(산 12: 필지를 못 찾음)' */
  function summary(r) {
    var p = [];
    if (r.done.length) p.push(r.done.length + '필지 가져옴');
    if (r.fail.length) p.push(r.fail.length + '필지 실패(' + r.fail.map(function (f) { return f.jibun + ': ' + f.why; }).join(', ') + ')');
    return p.length ? p.join(', ') : '이미 채워진 칸은 그대로 뒀어요(다시 받으려면 칸을 비우세요)';
  }

  var api = { fetchText: fetchText, fetchByPnu: fetchByPnu, fill: fill, summary: summary, pickParcel: pickParcel, split: split };
  root.ArapEum = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
