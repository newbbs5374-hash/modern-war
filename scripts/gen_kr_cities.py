# 대한민국 11개 도시의 도시 화면 칸(실제 행정구역 모양)을 만든다.
# 자료: southkorea/southkorea-maps kostat 2013 시군구(skorea_municipalities_geo_simple.json), 시도(skorea_provinces_geo_simple.json)
# 사용: python3 scripts/gen_kr_cities.py muni.json prov.json src/data/krCityShapes.ts
import json, math, sys
from shapely.geometry import shape, Point
from shapely.ops import unary_union

muni = json.load(open(sys.argv[1]))
prov = json.load(open(sys.argv[2]))
land = unary_union([shape(f['geometry']).buffer(0) for f in prov['features']])

# 도시: (id, 칸 수, 시군구 고르기, 도심 [경도,위도])
CITIES = [
    ('kr-0', 397, lambda c, n: c.startswith('11'), (126.978, 37.5665)),
    ('kr-1', 271, lambda c, n: c.startswith('21'), (129.075, 35.18)),
    ('kr-2', 271, lambda c, n: c.startswith('22'), (128.601, 35.871)),
    ('kr-3', 271, lambda c, n: c.startswith('24'), (126.851, 35.160)),
    ('kr-4', 271, lambda c, n: c.startswith('25'), (127.385, 36.350)),
    ('kr-5', 169, lambda c, n: c in ('35011', '35012'), (127.148, 35.824)),
    ('kr-6', 169, lambda c, n: c == '32030', (128.876, 37.752)),
    ('kr-7', 169, lambda c, n: c in ('39010', '39020'), (126.531, 33.4996)),
    # 11-24 대장 고향(여수·순천·익산)은 중도시 271칸
    ('kr-8', 271, lambda c, n: c == '36020', (127.662, 34.760)),
    ('kr-9', 271, lambda c, n: c == '36030', (127.487, 34.950)),
    ('kr-10', 271, lambda c, n: c == '35030', (126.957, 35.948)),
    # 11-25 내정 도시 인천(옹진군 섬은 뺌)·울산
    ('kr-11', 271, lambda c, n: c.startswith('23') and c != '23320', (126.705, 37.456)),
    ('kr-12', 271, lambda c, n: c.startswith('26'), (129.311, 35.539)),
    # 11-29 새 도시 26곳(kr-13~kr-38, 주요 8곳 271칸 · 지방 18곳 169칸)
    ('kr-13', 271, lambda c, n: n.startswith('수원시'), (127.03, 37.26)),
    ('kr-14', 271, lambda c, n: n.startswith('고양시'), (126.83, 37.66)),
    ('kr-15', 271, lambda c, n: n.startswith('용인시'), (127.18, 37.24)),
    ('kr-16', 271, lambda c, n: n.startswith('성남시'), (127.13, 37.42)),
    ('kr-17', 271, lambda c, n: c == '31240', (126.83, 37.2)),
    ('kr-18', 271, lambda c, n: n.startswith('청주시') or c == '33310', (127.49, 36.64)),
    ('kr-19', 271, lambda c, n: n.startswith('천안시'), (127.15, 36.81)),
    ('kr-20', 271, lambda c, n: n.startswith('창원시'), (128.68, 35.23)),
    ('kr-21', 169, lambda c, n: c == '31070', (127.11, 36.99)),
    ('kr-22', 169, lambda c, n: c == '31200', (126.78, 37.76)),
    ('kr-23', 169, lambda c, n: c == '32010', (127.73, 37.88)),
    ('kr-24', 169, lambda c, n: c == '32020', (127.95, 37.34)),
    ('kr-25', 169, lambda c, n: c == '32060', (128.59, 38.21)),
    ('kr-26', 169, lambda c, n: c == '33020', (127.93, 36.99)),
    ('kr-27', 169, lambda c, n: c == '29010', (127.29, 36.48)),
    ('kr-28', 169, lambda c, n: c == '34050', (126.45, 36.78)),
    ('kr-29', 169, lambda c, n: c == '35020', (126.71, 35.97)),
    ('kr-30', 169, lambda c, n: c == '36010', (126.39, 34.81)),
    ('kr-31', 169, lambda c, n: n.startswith('포항시'), (129.37, 36.02)),
    ('kr-32', 169, lambda c, n: c == '37020', (129.22, 35.86)),
    ('kr-33', 169, lambda c, n: c == '37040', (128.73, 36.57)),
    ('kr-34', 169, lambda c, n: c == '37050', (128.34, 36.12)),
    ('kr-35', 169, lambda c, n: c == '38030', (128.08, 35.18)),
    ('kr-36', 169, lambda c, n: c == '38070', (128.88, 35.23)),
    ('kr-37', 169, lambda c, n: c == '38090', (128.62, 34.88)),
    ('kr-38', 169, lambda c, n: c == '39020', (126.56, 33.25)),
]
SQ3 = math.sqrt(3)

def short(n):
    # "전주시완산구" → "완산구", "서귀포시" 그대로
    import re
    m = re.match(r'^([가-힣]+시)([가-힣]+구)$', n)
    if m: return m.group(2)
    return n

out = {}
for cid, target, pick, center in CITIES:
    feats = [f for f in muni['features'] if pick(f['properties']['code'], f['properties']['name'])]
    lat0 = center[1]
    cs = math.cos(math.radians(lat0))
    P = lambda lon, lat: (lon * cs, -lat)
    def proj_geom(g):
        from shapely.ops import transform
        return transform(lambda x, y, z=None: (x * cs, -y), g)
    gus = [(short(f['properties']['name']), proj_geom(shape(f['geometry']).buffer(0))) for f in feats]
    city = unary_union([g for _, g in gus])
    pland = proj_geom(land)
    cx, cy = P(*center)
    x0, y0, x1, y1 = city.bounds
    def cells(h):
        res = []
        rmin = int((y0 - cy) / (1.5 * h)) - 2
        rmax = int((y1 - cy) / (1.5 * h)) + 2
        for r in range(rmin, rmax + 1):
            qmin = int((x0 - cx) / (SQ3 * h) - r / 2) - 2
            qmax = int((x1 - cx) / (SQ3 * h) - r / 2) + 2
            for q in range(qmin, qmax + 1):
                x = cx + SQ3 * h * (q + r / 2)
                y = cy + 1.5 * h * r
                if city.contains(Point(x, y)): res.append((q, r, x, y))
        return res
    lo, hi = 1e-4, 1.0
    for _ in range(40):
        mid = math.sqrt(lo * hi)
        n = len(cells(mid))
        if n > target: lo = mid
        else: hi = mid
    h = hi
    tl = cells(h)
    # 가장 가까운 개수로(모자라면 lo 쪽)
    tl2 = cells(lo)
    if abs(len(tl2) - target) < abs(len(tl) - target): h, tl = lo, tl2
    # 도심 칸(0,0)이 꼭 들어가게
    if not any(q == 0 and r == 0 for q, r, _, _ in tl): tl.append((0, 0, cx, cy))
    have = {(q, r) for q, r, _, _ in tl}
    rows = []
    for q, r, x, y in tl:
        g = 0
        pt = Point(x, y)
        best = 1e9
        for i, (_, gg) in enumerate(gus):
            d = gg.distance(pt)
            if d < best: best, g = d, i
        rows.append(f'{q},{r},{g}')
    # 바깥 둘레(4칸) 가운데 땅인 칸: 이웃 땅(들판)으로 그림. 나머지는 바다
    D = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]
    ring = set(have)
    for _ in range(4):
        nx = set()
        for (q, r) in ring:
            for dq, dr in D: nx.add((q + dq, r + dr))
        ring |= nx
    outland = []
    for (q, r) in sorted(ring - have):
        x = cx + SQ3 * h * (q + r / 2)
        y = cy + 1.5 * h * r
        if pland.contains(Point(x, y)): outland.append(f'{q},{r}')
    out[cid] = {
        'k': round(h, 7), 'cs': round(cs, 6), 'c': center,
        'gu': [n for n, _ in gus], 't': ';'.join(rows), 'o': ';'.join(outland),
    }
    print(cid, len(tl), 'hex', round(h, 5), 'gu', len(gus), 'out-land', len(outland))

ts = '// 대한민국 11개 도시 화면 칸: 실제 행정구역(통계청 2013 시군구, southkorea/southkorea-maps) 모양. scripts/gen_kr_cities.py로 만듦.\n'
ts += '// k = 칸 크기(경도·위도 단위), cs = cos(위도), c = 도심 [경도,위도], gu = 구·군 이름, t = "q,r,구번호;…", o = 도시 밖 둘레 땅 칸 "q,r;…"(나머지는 바다)\n'
ts += 'export const KR_CITY_SHAPES: Record<string, { k: number; cs: number; c: [number, number]; gu: string[]; t: string; o: string }> = ' + json.dumps(out, ensure_ascii=False) + ';\n'
open(sys.argv[3], 'w').write(ts)
print(len(ts))
