# aptgame 데이터 갱신 (놀이용)

`aptgame.html`(대장아파트 시세 맞히기)이 읽는 `aptgame_data.json`을 다시 만드는 스크립트. 업무와 무관.

## 순서 (이 폴더에서)

키는 환경변수로만 준다. 값은 옵시디언 「API 키 모음」.

```
set DATA_GO_KR_API_KEY=...   (data.go.kr 디코딩 키)
set VWORLD_KEY=...           (브이월드 키)
python fetch.py raw.json     # 국토부 아파트 매매 실거래, 오늘 기준 최근 24개월(APTGAME_MONTHS로 조정), 11개 구
python bld.py <region_codes.txt 경로>   # 건축물대장(총괄표제부·표제부) → bld.json, 프록시 /bld
python build2.py             # 단지·평형별 거래 + 단지 정보 → data2.json
python geo.py                # 브이월드 좌표 + 수동 보정 → 레포 루트 aptgame_data.json
```

- 단지 목록은 `build.py`의 `C`(구, 실거래 단지명, 화면 이름). `*`로 끝나면 이름 앞부분 일치(여러 단지 합침).
- `region_codes.txt`는 법정동코드 표(탭 구분: 코드, 이름, 폐지여부). 우진 PC에는 `C:/Users/wjjun/mcp/real-estate-mcp/src/real_estate/resources/region_codes.txt`.
- 직거래·해제 건, 전용 49㎡ 미만은 뺀다. 평형은 전용 ㎡ 정수 단위.
- raw.json·bld.json·data2.json은 중간 파일이라 올리지 않는다.
