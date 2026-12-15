// arap_eum.js: 필지 고르기(동·지번·산), 채우기(글 있는 칸은 그대로, pnu 있으면 검색 없이)
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'arap_eum.js'));
const it = (id, parcel) => ({ id, address: { parcel } });
const items = [it('1144012300104130015', '서울특별시 마포구 망원동 413-15'), it('1144012300104130005', '서울특별시 마포구 망원동 413-5'), it('1144012300204130005', '서울특별시 마포구 망원동 산413-5')];
assert.strictEqual(E.pickParcel(items, '서울특별시 마포구 망원동 413-5').pnu, '1144012300104130005');
assert.strictEqual(E.pickParcel(items, '망원동 산 413-5').pnu, '1144012300204130005', '산은 PNU 11번째 자리 2');
assert.strictEqual(E.pickParcel(items, '서울특별시 마포구 합정동 413-5'), null, '동이 다르면 안 고름');
assert.strictEqual(E.pickParcel(items, '망원동 413-6'), null);
assert.deepStrictEqual(E.split('개봉동 457-15번지'), { pre: '개봉동', jibun: '457-15', dong: '개봉동' });

// fill: fetch 흉내
global.fetch = async (u) => ({ json: async () => /pnu=1144012300104130005/.test(u) ? { ok: true, kuk: 'a', other: '', sihang: '', text: 'T413-5' } : { ok: false, error: '토지이음 응답 500' } });
(async () => {
  const r = await E.fill([{ jibun: '413-5', pnu: '1144012300104130005' }, { jibun: '413-6', pnu: '1144012300104130006' }, { jibun: '1', pnu: '1144012300100010000' }], { '1': '이미 붙여 넣은 글' });
  assert.deepStrictEqual(r.raws, { '1': '이미 붙여 넣은 글', '413-5': 'T413-5' });
  assert.deepStrictEqual(r.done, ['413-5']);
  assert.deepStrictEqual(r.fail, [{ jibun: '413-6', why: '토지이음 응답 500' }]);
  assert.strictEqual(E.summary(r), '1필지 가져옴, 1필지 실패(413-6: 토지이음 응답 500)');
  const f = await E.fill([{ jibun: '1', pnu: '1144012300104130005' }], { '1': '옛 글' }, { force: true });
  assert.strictEqual(f.raws['1'], 'T413-5', 'force면 덮어씀');
  console.log('eum_fill ok');
})().catch(e => { console.error(e); process.exit(1); });
