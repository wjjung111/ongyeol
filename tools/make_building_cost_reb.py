# 한국부동산원 건물신축단가표(엑셀 둘째 시트) → arap_building_cost_reb_data.js
# 사용: python tools/make_building_cost_reb.py <엑셀 경로> [시트 이름]
# 시트 모양: 3행 제목(구분·분류·분류번호·용도·구조·1급수~5급수·내용년수), 4행부터 자료. 급수 칸이 빈 곳은 그 급수 없음.
import sys, re, json, os, openpyxl
src = sys.argv[1]
name = sys.argv[2] if len(sys.argv) > 2 else '건물신축단가(부동산원)'
ws = openpyxl.load_workbook(src, data_only=True)[name]
rows = list(ws.iter_rows(values_only=True))
title = str(rows[0][1] or '').strip()
assert [str(c) for c in rows[2][:11]] == ['구분', '분류', '분류번호', '용도', '구조', '1급수', '2급수', '3급수', '4급수', '5급수', '내용년수'], rows[2]
recs = []
for r in rows[3:]:
    if r[0] is None and r[1] is None:
        continue
    no, cat, code, usage, struct = r[0], str(r[1]).strip(), str(r[2]).strip(), str(r[3]).strip(), re.sub(r'\s+', ' ', str(r[4])).strip()
    m = re.match(r'^(\d+)\((\d+)[∼~](\d+)\)$', str(r[10]).strip())
    assert m, r
    for g in range(1, 6):
        v = r[4 + g]
        if v is None:
            continue
        assert isinstance(v, int) and v > 100000, r
        recs.append({'id': 'reb-2025-%03d-%d' % (no, g), 'category': cat, 'classificationCode': code, 'usage': usage,
                     'structure': struct, 'grade': g, 'standardUnitCost': v, 'unit': 'KRW/m2',
                     'usefulLifeYears': int(m.group(1)), 'usefulLifeMinYears': int(m.group(2)), 'usefulLifeMaxYears': int(m.group(3))})
out = {'schemaVersion': '1.0', 'title': title, 'basisYear': 2025, 'basisMonth': 7, 'recordCount': len(recs), 'records': recs}
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'arap_building_cost_reb_data.js')
with open(dst, 'w', encoding='utf-8', newline='\n') as f:
    f.write('window.ARAP_BUILDING_COSTS_REB=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(title, len(recs), '건')
