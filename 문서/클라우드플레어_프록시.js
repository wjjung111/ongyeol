/**
 * 온결 — 클라우드플레어 Worker 프록시
 *
 * 하는 일
 *  - 브라우저에서 직접 못 부르는(CORS 차단) 공공 API를 대신 호출해서 결과를 돌려준다.
 *  - API 키는 이 서버 안(환경변수)에만 있어 페이지에 노출되지 않는다.
 *
 * 지원 경로
 *  /bld?pnu=41173...0005              건축물대장 층별개요 (국토부 건축HUB, op 생략 시 기본)
 *  /bld?op=getBrTitleInfo&pnu=...      건축물대장 표제부 (구조·주용도·사용승인일·층수·면적·주차장 등)
 *  /bld?op=getBrFlrOulnInfo&pnu=...    건축물대장 층별개요 (명시적으로 지정할 때)
 *  /bld?op=getBrRecapTitleInfo&pnu=... 총괄표제부 (여러 동인 경우)
 *  /bld?op=getBrJijiguInfo&pnu=...     지역/지구/구역
 *  /bld?op=getBrBasisOulnInfo&pnu=...  기본개요
 *  /bld?op=getBrExposInfo&pnu=...&dongNm=101동            전유부 (집합건물 호 목록 — 동 이름으로 거름)
 *  /bld?op=getBrExposPubuseAreaInfo&pnu=...&dongNm=101동&hoNm=102호   전유공용면적 (호 하나의 전유·공용 내역)
 *  /bld?op=getBrAtchJibunInfo&pnu=...  부속지번 (대장의 관련지번 — 3판부터)
 *    공통 추가 파라미터: pageNo(기본 1), numOfRows(기본 200, 최대 1000), dongNm, hoNm — 있으면 그대로 국토부 API에 전달
 *  /rone?...                          부동산원 R-ONE (지가변동률 등 — 쿼리 그대로 전달)
 *  /rtms?LAWD_CD=41480&DEAL_YMD=202608[&pageNo=1&numOfRows=1000][&svc=rent|silv|rh]
 *                                     국토부 아파트 매매 실거래가 자료(svc=rent면 전월세, svc=silv면 분양권, 입주권 전매 - 5판부터,
 *                                     svc=rh면 연립다세대 매매 - 6판부터). XML 그대로 전달 (4판부터)
 *  /eum?pnu=<19자리>                   토지이음 토지이용계획 「지역지구등 지정여부」 세 칸 → JSON {kuk, other, sihang, text}
 *                                     text = 토지이음 화면에서 복사해 붙이는 글과 같은 모양(앱의 토이계 정리 함수가 그대로 받음) - 7판부터
 *
 * 버전: 8 (2026-12-15 — 연립다세대 매매 주소 RTMSDataSvcRHTrade2로 고침. 7판: /eum 토지이음 토지이용계획. 6판: /rtms svc=rh 연립다세대 매매. 5판: svc=silv 전매, 4판: /rtms 아파트 실거래). 상태 확인(/) 응답의 ver 값으로 확인.
 *
 * 설치법: 문서/클라우드플레어_프록시_설정.md 참고.
 * 환경변수(Settings → Variables and Secrets):
 *  DATAGO_KEY  공공데이터포털 일반 인증키(Decoding 아닌 원문 그대로. %2B 등 인코딩된 형태면 그대로 넣기)
 *  RONE_KEY    부동산원 R-ONE 키 (지가변동률 붙일 때 추가 — 없으면 /rone만 비활성)
 */

// 우리 페이지에서만 쓰도록 허용할 출처(Origin) 목록
const ALLOW_ORIGINS = [
  "https://wjjung111.github.io",
];

function corsHeaders(origin) {
  const ok = ALLOW_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOW_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    try {
      // ── 건축물대장: /bld?pnu=<19자리 PNU>&op=<오퍼레이션, 생략 시 층별개요> ──
      if (url.pathname === "/bld") {
        const pnu = String(url.searchParams.get("pnu") || "");
        if (!/^\d{19}$/.test(pnu)) return json({ error: "pnu 19자리 필요" }, 400, cors);
        if (!env.DATAGO_KEY) return json({ error: "서버에 DATAGO_KEY 미설정" }, 500, cors);
        const ALLOWED_OPS = [
          "getBrFlrOulnInfo",        // 층별개요
          "getBrTitleInfo",          // 표제부
          "getBrRecapTitleInfo",     // 총괄표제부(여러 동)
          "getBrJijiguInfo",         // 지역/지구/구역
          "getBrBasisOulnInfo",      // 기본개요
          "getBrExposPubuseAreaInfo",// 전유공용면적 (호별 전유·공용 내역)
          "getBrExposInfo",          // 전유부 (호 목록)
          "getBrAtchJibunInfo",      // 부속지번 (대장의 '관련지번')
        ];
        const op = ALLOWED_OPS.includes(url.searchParams.get("op")) ? url.searchParams.get("op") : "getBrFlrOulnInfo";
        const sigungu = pnu.slice(0, 5), bjdong = pnu.slice(5, 10);
        const platGb = pnu.charAt(10) === "2" ? "1" : "0"; // 필지구분(1일반/2산)→대장(0대지/1산)
        const bun = pnu.slice(11, 15), ji = pnu.slice(15, 19);
        // 페이지·행수·동·호 — 페이지에서 보내온 값이 있으면 그대로 전달 (행수는 1~1000으로 제한)
        const pageNo = Math.max(1, parseInt(url.searchParams.get("pageNo") || "1", 10) || 1);
        const numOfRows = Math.min(1000, Math.max(1, parseInt(url.searchParams.get("numOfRows") || "200", 10) || 200));
        const dongNm = url.searchParams.get("dongNm") || "";
        const hoNm = url.searchParams.get("hoNm") || "";
        // 키가 이미 URL인코딩된 형태(%2B 포함 등)면 그대로, 아니면 인코딩해서 붙임
        const key = /%[0-9A-Fa-f]{2}/.test(env.DATAGO_KEY) ? env.DATAGO_KEY : encodeURIComponent(env.DATAGO_KEY);
        const target = `https://apis.data.go.kr/1613000/BldRgstHubService/${op}`
          + `?sigunguCd=${sigungu}&bjdongCd=${bjdong}&platGbCd=${platGb}&bun=${bun}&ji=${ji}`
          + `&numOfRows=${numOfRows}&pageNo=${pageNo}`
          + (dongNm ? `&dongNm=${encodeURIComponent(dongNm)}` : "")
          + (hoNm ? `&hoNm=${encodeURIComponent(hoNm)}` : "")
          + `&_type=json&serviceKey=${key}`;
        const r = await fetch(target);
        const body = await r.text();
        return new Response(body, { status: r.status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
      }

      // ── R-ONE 프록시 (쿼리 그대로 전달, KEY만 서버가 주입) ──
      //  /rone      자료조회  SttsApiTblData.do  (예: STATBL_ID=..&DTACYCLE_CD=MM&WRTTIME_IDTFR_ID=202501)
      //  /rone-list 통계목록  SttsApiTbl.do      (예: STATBL_NM=지가변동률)
      if (url.pathname === "/rone" || url.pathname === "/rone-list") {
        if (!env.RONE_KEY) return json({ error: "서버에 RONE_KEY 미설정" }, 500, cors);
        const qs = new URLSearchParams(url.searchParams);
        qs.set("KEY", env.RONE_KEY);
        if (!qs.get("Type")) qs.set("Type", "json");
        const api = url.pathname === "/rone" ? "SttsApiTblData.do" : "SttsApiTbl.do";
        const target = "https://www.reb.or.kr/r-one/openapi/" + api + "?" + qs.toString();
        const r = await fetch(target);
        const body = await r.text();
        return new Response(body, { status: r.status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
      }

      // ── 국토부 실거래: /rtms?LAWD_CD=<5자리>&DEAL_YMD=<YYYYMM>[&pageNo&numOfRows][&svc=rent|silv|rh] ──
      if (url.pathname === "/rtms") {
        const lawd = String(url.searchParams.get("LAWD_CD") || "");
        const ymd = String(url.searchParams.get("DEAL_YMD") || "");
        if (!/^\d{5}$/.test(lawd) || !/^\d{6}$/.test(ymd)) return json({ error: "LAWD_CD 5자리, DEAL_YMD 6자리 필요" }, 400, cors);
        if (!env.DATAGO_KEY) return json({ error: "서버에 DATAGO_KEY 미설정" }, 500, cors);
        const pageNo = Math.max(1, parseInt(url.searchParams.get("pageNo") || "1", 10) || 1);
        const numOfRows = Math.min(1000, Math.max(1, parseInt(url.searchParams.get("numOfRows") || "1000", 10) || 1000));
        const svcName = url.searchParams.get("svc");
        const svc = svcName === "rent"
          ? "RTMSDataSvcAptRent/getRTMSDataSvcAptRent"
          : svcName === "silv"
            ? "RTMSDataSvcSilvTrade/getRTMSDataSvcSilvTrade"
            : svcName === "rh"
              ? "RTMSDataSvcRHTrade2/getRTMSDataSvcRHTrade2" // 연립다세대 매매는 2026 새 주소(…Trade2, 옛 주소는 키 미등록으로 막힘)
              : "RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade";
        const key = /%[0-9A-Fa-f]{2}/.test(env.DATAGO_KEY) ? env.DATAGO_KEY : encodeURIComponent(env.DATAGO_KEY);
        const target = `https://apis.data.go.kr/1613000/${svc}?serviceKey=${key}&LAWD_CD=${lawd}&DEAL_YMD=${ymd}&numOfRows=${numOfRows}&pageNo=${pageNo}`;
        const r = await fetch(target);
        const body = await r.text(); // 키 미등록 등은 403 + XML 본문 → 상태 200으로 넘겨 화면이 본문을 읽게 함
        return new Response(body, { status: 200, headers: { ...cors, "Content-Type": "application/xml; charset=utf-8" } });
      }

      // ── 토지이음 토지이용계획: /eum?pnu=<19자리> (7판) ──
      if (url.pathname === "/eum") {
        const pnu = String(url.searchParams.get("pnu") || "");
        if (!/^\d{19}$/.test(pnu)) return json({ error: "pnu 19자리 필요" }, 400, cors);
        const r = await fetch(`https://www.eum.go.kr/web/ar/lu/luLandDet.jsp?pnu=${pnu}&mode=search&isNoScr=script&selGbn=umd`,
          { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Accept-Language": "ko-KR,ko;q=0.9" } });
        if (!r.ok) return json({ error: "토지이음 응답 " + r.status }, 502, cors);
        const html = new TextDecoder("euc-kr").decode(await r.arrayBuffer());
        const out = eumParse(html);
        if (!out) return json({ error: "토지이음 화면에서 지역지구등 칸을 못 찾음" }, 502, cors);
        return json({ ok: true, pnu, ...out }, 200, cors);
      }

      // ── 상태 확인: / ──
      return json({ ok: true, service: "ongyeol-proxy", ver: 8, paths: ["/bld?pnu=", "/rone?...", "/rtms?LAWD_CD=&DEAL_YMD=", "/eum?pnu="] }, 200, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 502, cors);
    }
  },
};

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}

/* 토지이음 토지이용계획 상세(luLandDet.jsp) HTML → 세 칸 글.
 * present_mark1 = 「국토계획법」 지역ㆍ지구등, 2 = 다른 법령 등, 3 = 「토지이용규제 기본법 시행령」 제9조 제4항 사항.
 * 칸 안의 설명 팝업(div.layer_pop)과 숨은 입력은 지우고 글만. text는 토지이음에서 복사한 글과 같은 줄 모양으로 만든다.
 * (tests/eum_parse.cjs가 이 함수를 떼어 내 실제 페이지로 검증) */
function eumParse(html) {
  const cell = (n) => {
    const m = html.match(new RegExp('<td[^>]*id="present_mark' + n + '"[^>]*>'));
    if (!m) return null;
    let h = html.slice(m.index + m[0].length);
    h = h.slice(0, h.indexOf("</td>"));
    // div.layer_pop 통째로 지우기(안쪽 div 깊이 세기)
    for (let i = h.indexOf('<div class="layer_pop'); i >= 0; i = h.indexOf('<div class="layer_pop')) {
      let d = 0, j = i;
      const re = /<\/?div\b[^>]*>/g; re.lastIndex = i;
      for (let t; (t = re.exec(h));) { d += t[0][1] === "/" ? -1 : 1; if (d === 0) { j = re.lastIndex; break; } }
      if (j === i) break;
      h = h.slice(0, i) + h.slice(j);
    }
    return h.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
      .replace(/&#(\d+);/g, (x, c) => String.fromCharCode(+c)).replace(/&amp;/g, "&")
      .split("\n").map((t) => t.replace(/[ \t\r]+/g, " ").trim()).filter(Boolean).join("\n");
  };
  const kuk = cell(1), other = cell(2), sihang = cell(3);
  if (kuk == null && other == null && sihang == null) return null;
  const text = "「국토의 계획 및 이용에 관한 법률」에 따른 지역ㆍ지구등\t" + (kuk || "") + "\n"
    + "다른 법령 등에 따른 지역ㆍ지구등\t" + (other || "") + "\n"
    + "「토지이용규제 기본법 시행령」\n제9조 제4항 각 호에 해당되는 사항\n\n" + (sihang || "");
  return { kuk: kuk || "", other: other || "", sihang: sihang || "", text };
}
