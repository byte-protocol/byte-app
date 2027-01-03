"""Builds ui/world.js (offline world map data) from Natural Earth 1:10m countries (public domain) via world-atlas (ISC).
Usage: python build_world.py countries-10m.json ../ui/world.js countries.json
Second source (ISO codes): https://cdn.jsdelivr.net/npm/world-countries@5/countries.json (npm world-countries, ODbL data from mledoze; only used to map ISO numeric to alpha-2 at build time, nothing of it is shipped except the 2-letter codes).
Source file: https://cdn.jsdelivr.net/npm/world-atlas@2/countries-10m.json (npm package world-atlas 2.x).
Output: window.BYTE_WORLD = [[iso2 or "", name, [ring, ...]], ...] (the app shows countryName(iso2), the same list as the sign-up); ring = flat [x0, y0, dx, dy, ...] in 1/50 degree, first pair absolute, outer rings only."""
import json
import sys

UNIT = 50
TOL = 0.6   # Douglas-Peucker tolerance in 1/50 degree (about 1.3 km)
NAMES = {
    "Antigua and Barb.": "Antigua and Barbuda", "Ashmore and Cartier Is.": "Ashmore and Cartier Islands", "Bosnia and Herz.": "Bosnia and Herzegovina",
    "Br. Indian Ocean Ter.": "British Indian Ocean Territory", "British Virgin Is.": "British Virgin Islands", "Cayman Is.": "Cayman Islands",
    "Central African Rep.": "Central African Republic", "Clipperton I.": "Clipperton Island", "Cook Is.": "Cook Islands", "Coral Sea Is.": "Coral Sea Islands",
    "Cyprus U.N. Buffer Zone": "Cyprus Buffer Zone", "Dem. Rep. Congo": "DR Congo", "Congo": "Republic of the Congo", "Dominican Rep.": "Dominican Republic",
    "Eq. Guinea": "Equatorial Guinea", "Faeroe Is.": "Faroe Islands", "Falkland Is.": "Falkland Islands", "Fr. Polynesia": "French Polynesia",
    "Fr. S. Antarctic Lands": "French Southern Lands", "Heard I. and McDonald Is.": "Heard and McDonald Islands", "Indian Ocean Ter.": "Indian Ocean Territories",
    "Macedonia": "North Macedonia", "Marshall Is.": "Marshall Islands", "N. Cyprus": "Northern Cyprus", "N. Mariana Is.": "Northern Mariana Islands",
    "Pitcairn Is.": "Pitcairn Islands", "S. Geo. and the Is.": "South Georgia and Islands", "S. Sudan": "South Sudan", "Solomon Is.": "Solomon Islands",
    "Spratly Is.": "Spratly Islands", "St-Martin": "Saint Martin", "St-Barthélemy": "Saint Barthélemy", "St. Kitts and Nevis": "Saint Kitts and Nevis",
    "St. Pierre and Miquelon": "Saint Pierre and Miquelon", "St. Vin. and Gren.": "Saint Vincent and the Grenadines", "Turks and Caicos Is.": "Turks and Caicos Islands",
    "U.S. Minor Outlying Is.": "US Minor Outlying Islands", "U.S. Virgin Is.": "US Virgin Islands", "USNB Guantanamo Bay": "Guantanamo Bay",
    "United States of America": "United States", "W. Sahara": "Western Sahara", "Wallis and Futuna Is.": "Wallis and Futuna", "eSwatini": "Eswatini",
    "Palestine": "Palestine", "Vatican": "Vatican City",
}


def fix(s):
    try:
        s = s.encode("latin1").decode("utf8")   # the source file has doubly encoded accents
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return NAMES.get(s, s)


def dp(pts, tol):
    keep = [False] * len(pts); keep[0] = keep[-1] = True; st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop(); (ax, ay), (bx, by) = pts[a], pts[b]; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy; best, bi = -1, a
        for i in range(a + 1, b):
            px, py = pts[i]
            d = ((px - ax) ** 2 + (py - ay) ** 2) if L == 0 else (abs(dy * (px - ax) - dx * (py - ay)) / L ** 0.5) ** 2
            if d > best: best, bi = d, i
        if best > tol * tol and bi > a: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


# ISO entries that Natural Earth only has as part of a bigger country (France overseas, Norway, Australia, NZ, Netherlands): one speck each so every ISO country is on the map
EXTRA = {"BQ": (-68.3, 12.2, "Bonaire, Sint Eustatius and Saba"), "BV": (3.36, -54.42, "Bouvet Island"), "CC": (96.83, -12.17, "Cocos (Keeling) Islands"), "CX": (105.63, -10.49, "Christmas Island"),
         "GF": (-53.0, 4.0, "French Guiana"), "GP": (-61.58, 16.25, "Guadeloupe"), "MQ": (-61.0, 14.64, "Martinique"), "RE": (55.5, -21.1, "Reunion"),
         "SJ": (16.0, 78.0, "Svalbard and Jan Mayen"), "TK": (-171.85, -9.2, "Tokelau"), "YT": (45.17, -12.83, "Mayotte")}


def main(src, out, codes):
    num = {c['ccn3']: c['cca2'] for c in json.load(open(codes, encoding='utf8')) if c.get('ccn3')}
    t = json.load(open(src, encoding="utf8")); sx, sy = t["transform"]["scale"]; tx, ty = t["transform"]["translate"]
    arcs = []
    for a in t["arcs"]:
        x = y = 0; pts = []
        for dx, dy in a: x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    def ring(idx):
        pts = []
        for i in idx:
            seg = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts += seg if not pts else seg[1:]
        return pts
    res = []; nrings = 0
    for g in t["objects"]["countries"]["geometries"]:
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        rings = []
        for p in polys:
            raw = ring(p[0]); un = [raw[0]]; shift = 0.0   # unwrap the antimeridian: keep the ring continuous (drawn again at +-360)
            for (lo0, _), (lo1, la1) in zip(raw, raw[1:]):
                if lo1 - lo0 > 180: shift -= 360
                elif lo1 - lo0 < -180: shift += 360
                un.append((lo1 + shift, la1))
            if abs(un[-1][0] - un[0][0]) > 180:   # a ring around the pole (Antarctica): close it along the pole
                un += [(un[-1][0], -90.0), (un[0][0], -90.0)]
            pts = [(round(lon * UNIT), round(lat * UNIT)) for lon, lat in un]
            q = [pts[0]]
            for pt in pts[1:]:
                if pt != q[-1]: q.append(pt)
            if len(q) > 3: q = dp(q, TOL)
            if len(q) < 3: x, y = q[0]; q = [(x, y), (x + 1, y), (x + 1, y + 1)]   # keep a speck so tiny islands stay visible as a dot
            flat = []; px = py = 0
            for x, y in q: flat += [x - px, y - py]; px, py = x, y
            rings.append(flat)
        nrings += len(rings); res.append([num.get(g.get("id"), ""), fix(g["properties"]["name"]), rings])
    for k, (lo, la, n) in EXTRA.items():
        if not any(r[0] == k for r in res): res.append([k, n, [[round(lo * UNIT), round(la * UNIT), 1, 0, 0, 1]]])
    res.sort(key=lambda r: r[1])
    with open(out, "w", encoding="utf8", newline="\n") as f:
        f.write("// Natural Earth 1:10m countries (public domain) via world-atlas (ISC); %d countries and territories, %d outer rings, delta-coded in 1/%d degree. Built by tools/build_world.py\n" % (len(res), nrings, UNIT))
        f.write("window.BYTE_WORLD=" + json.dumps(res, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(len(res), "countries", nrings, "rings")


main(sys.argv[1], sys.argv[2], sys.argv[3])
