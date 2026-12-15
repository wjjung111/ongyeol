# -*- coding: utf-8 -*-
"""온결 앱 저장소 압축값 풀기(arap_storage.js 2026-12-16 압축 저장과 짝).
크롬 Local Storage(leveldb)를 직접 읽을 때, 값이 '\\u0001LZ1'로 시작하면 이걸로 푼다.
    from arap_lz import arap_decode
    plain = arap_decode(value)   # 압축 아니면 그대로 돌려줌
    python tools/arap_lz.py 파일   # 파일 내용(UTF-8)을 풀어 표준출력
"""
import sys

LZ_MARK = '\u0001LZ1'


def _decompress(length, reset, get):
    dictionary = {0: 0, 1: 1, 2: 2}
    enlarge, dsize, nbits = 4, 4, 3
    result = []
    d = {'v': get(0), 'p': reset, 'i': 1}

    def rd(n):
        b, maxp, pw = 0, 1 << n, 1
        while pw != maxp:
            r = d['v'] & d['p']
            d['p'] >>= 1
            if d['p'] == 0:
                d['p'] = reset
                d['v'] = get(d['i'])
                d['i'] += 1
            b |= (1 if r > 0 else 0) * pw
            pw <<= 1
        return b

    nxt = rd(2)
    if nxt == 0:
        c = chr(rd(8))
    elif nxt == 1:
        c = chr(rd(16))
    else:
        return ''
    dictionary[3] = c
    w = c
    result.append(c)
    while True:
        if d['i'] > length:
            return ''
        c = rd(nbits)
        if c == 0:
            dictionary[dsize] = chr(rd(8)); dsize += 1; c = dsize - 1; enlarge -= 1
        elif c == 1:
            dictionary[dsize] = chr(rd(16)); dsize += 1; c = dsize - 1; enlarge -= 1
        elif c == 2:
            return ''.join(result)
        if enlarge == 0:
            enlarge = 1 << nbits; nbits += 1
        if c in dictionary and dictionary[c] not in (0, 1, 2):
            entry = dictionary[c]
        elif c == dsize:
            entry = w + w[0]
        else:
            return None
        result.append(entry)
        dictionary[dsize] = w + entry[0]; dsize += 1
        enlarge -= 1
        w = entry
        if enlarge == 0:
            enlarge = 1 << nbits; nbits += 1


def decompress_from_utf16(s):
    if not s:
        return ''
    # JS 문자열은 UTF-16 코드 단위 — 서로게이트 쌍이 섞이지 않게 코드 단위로 나눈다
    units = []
    for ch in s:
        o = ord(ch)
        if o > 0xFFFF:
            o -= 0x10000
            units += [0xD800 + (o >> 10), 0xDC00 + (o & 0x3FF)]
        else:
            units.append(o)
    out = _decompress(len(units), 16384, lambda i: (units[i] - 32) if i < len(units) else -32)
    if out is None:
        return None
    # 결과도 코드 단위 문자열 → 서로게이트 쌍 합치기
    return out.encode('utf-16-le', 'surrogatepass').decode('utf-16-le')


def arap_decode(value):
    if isinstance(value, str) and value.startswith(LZ_MARK):
        v = decompress_from_utf16(value[len(LZ_MARK):])
        return value if v is None else v
    return value


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    data = open(sys.argv[1], encoding='utf-8', errors='surrogatepass').read()
    print(arap_decode(data))
