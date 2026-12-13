"""
Делает лёгкую векторную подложку карты (mapbg.js) из выгрузки OpenStreetMap.

Как получить данные: overpass-turbo.eu → запрос (улицы, ж/д, вода, жилые и
промышленные зоны) → Export → GeoJSON. Затем:
    python tools/osm2svg.py export.geojson -o mapbg.js
Данные © участники OpenStreetMap, лицензия ODbL.
"""
import argparse, json, math

# Границы схемы (Караганда) и размер холста в единицах SVG
LON0, LON1, LAT0, LAT1 = 72.99, 73.26, 49.765, 49.922
W = 400
KX = math.cos(math.radians((LAT0 + LAT1) / 2))
S = W / ((LON1 - LON0) * KX)
H = round((LAT1 - LAT0) * S)

def xy(lon, lat):
    return ((lon - LON0) * KX * S, (LAT1 - lat) * S)

def dp(pts, eps):
    """Упрощение линии (Дуглас — Пекер)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs(dy * x - dx * y + x2 * y1 - y2 * x1) / n
            if d > best:
                best, bi = d, i
        if best > eps:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

def area(pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2

def inside(pts, pad=40):
    return any(-pad <= x <= W + pad and -pad <= y <= H + pad for x, y in pts)

def path(pts, close):
    s = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)
    return s + ('Z' if close else '')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('-o', '--out', default='mapbg.js')
    a = ap.parse_args()
    feats = json.load(open(a.src, encoding='utf-8'))['features']
    layers = {k: [] for k in ('res', 'ind', 'water', 'river', 'major', 'minor', 'rail')}
    for f in feats:
        p, g = f['properties'], f['geometry']
        rings = []
        if g['type'] == 'Polygon':
            rings = [g['coordinates'][0]]
        elif g['type'] == 'MultiPolygon':
            rings = [poly[0] for poly in g['coordinates']]
        elif g['type'] == 'LineString':
            rings = [g['coordinates']]
        else:
            continue
        lu, hw = p.get('landuse'), p.get('highway')
        if lu == 'residential' and g['type'] != 'LineString': key, eps, minA, close = 'res', 0.8, 8, True
        elif lu == 'industrial' and g['type'] != 'LineString': key, eps, minA, close = 'ind', 0.8, 8, True
        elif p.get('natural') == 'water' and g['type'] != 'LineString': key, eps, minA, close = 'water', 0.7, 10, True
        elif p.get('waterway') == 'river': key, eps, minA, close = 'river', 0.6, 0, False
        elif hw in ('motorway', 'trunk', 'primary'): key, eps, minA, close = 'major', 0.5, 0, False
        elif hw == 'secondary': key, eps, minA, close = 'minor', 0.6, 0, False
        elif p.get('railway') == 'rail' and not p.get('service'): key, eps, minA, close = 'rail', 0.8, 0, False
        else:
            continue
        for r in rings:
            pts = [xy(lon, lat) for lon, lat in r]
            if not inside(pts):
                continue
            if close:
                pts = pts[:-1] if pts[0] == pts[-1] else pts
                if area(pts) < minA:
                    continue
            pts = dp(pts, eps)
            if len(pts) < (3 if close else 2):
                continue
            layers[key].append(path(pts, close))
    out = {k: ''.join(v) for k, v in layers.items()}
    with open(a.out, 'w', encoding='utf-8') as fh:
        fh.write('// Подложка карты из OpenStreetMap (© участники OpenStreetMap, ODbL). Сделано tools/osm2svg.py\n')
        fh.write(f'const MAPBG = {{ w: {W}, h: {H}, lon0: {LON0}, lat1: {LAT1}, kx: {KX:.6f}, s: {S:.3f},\n')
        for k, v in out.items():
            fh.write(f"  {k}: '{v}',\n")
        fh.write('};\n')
    print(a.out, {k: len(v) for k, v in out.items()}, 'H =', H)

if __name__ == '__main__':
    main()
