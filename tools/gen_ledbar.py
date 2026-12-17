"""ディスプレイと盤面の境目の光の帯(→docs/65 §65.20)を src/css/turf.css の末尾に書き出す。
両端は帯ごと斜めに折れて段落ちする。形は CURVE、色は BANDS(上から 1px ずつ)。python tools/gen_ledbar.py → build.py"""
import pathlib
from urllib.parse import quote
A, D, B, SH, W = 12, 6, 10, 10, 48          # 上の光の高さ / 下がる量 / 帯の厚み / 下の影 / 端の幅
H = A + D + B + SH


def arc(c, r=4.5):
    """折れる角を、ガラス管のように少し丸める"""
    out = [c[0]]
    for a, v, b in zip(c, c[1:], c[2:]):
        def to(w):
            d = ((w[0] - v[0]) ** 2 + (w[1] - v[1]) ** 2) ** .5
            return [v[k] + (w[k] - v[k]) * r / d for k in (0, 1)]
        p, q = to(a), to(b)
        out += [tuple(round((1 - t) ** 2 * p[k] + 2 * (1 - t) * t * v[k] + t * t * q[k], 2) for k in (0, 1)) for t in (i / 6 for i in range(7))]
    return out + [c[-1]]


CURVE = arc([(0, 6), (22, 6), (29, 0), (48, 0)])
BANDS = ["#ffb3bd", "#ff3f5a", "#e0213f", "#a50e25", "#22030a", "#8d6670", "#43343b", "#333138", "#24262e", "#050608"]
GLOW = [(-i, round(.4 * (1 - (i - 3) / 9) ** 1.6, 3)) for i in range(3, 12)]
SHADE = [(B + i, round(.5 * (1 - i / SH) ** 1.4, 3)) for i in range(SH)]
MARK = "/* 光の帯の段"


def line(dy, rev=False):
    return " ".join(f"{x:g},{A + y + dy:g}" for x, y in (reversed(CURVE) if rev else CURVE))


def poly(t, b, attr):
    return f'<polygon {attr} points="{line(t)} {line(b, True)}"/>'


def end(flip):
    g = f' transform="matrix(-1 0 0 1 {W} 0)"' if flip else ""
    s = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><defs><linearGradient id="d"><stop stop-color="#140005" stop-opacity=".5"/>'
         f'<stop offset="1" stop-color="#140005" stop-opacity="0"/></linearGradient></defs><g{g}>'
         f'<polygon fill="#0c0d11" points="0,{A - 3} {line(.5)} {W},{A - 3}"/>')
    s += "".join(poly(o, o + 1, f'fill="#ff3d5a" fill-opacity="{a:g}"') for o, a in GLOW)
    s += poly(-2, 0, 'fill="#41444e"') + poly(-1, 1, 'fill="#050608"')
    s += "".join(poly(i, B, f'fill="{c}"') for i, c in enumerate(BANDS)) + poly(0, B, 'fill="url(#d)"')
    s += "".join(poly(o, o + 1, f'fill-opacity="{a:g}"') for o, a in SHADE)
    return 'url("data:image/svg+xml,' + quote(s + "</g></svg>", safe=" =:/,.()-;").replace("'", "%27") + '")'


def mid():
    st = [("transparent", 0, A - 11)] + [(f"rgba(255,61,90,{a:g})", A + o, A + o + 1) for o, a in reversed(GLOW)]
    st += [("#41444e", A - 2, A - 1), ("#050608", A - 1, A)] + [(c, A + i, A + i + 1) for i, c in enumerate(BANDS)]
    st += [(f"rgba(0,0,0,{a:g})", A + o, A + o + 1) for o, a in SHADE] + [("transparent", A + B + SH, H)]
    return "linear-gradient(180deg," + ",".join(f"{c} {a}px {b}px" for c, a, b in st) + ")"


HB = ["#050608"] + BANDS[:4] + ["#22030a", "#8d6670", "#24262e"]          # ヘッダーの線: 暗い溝 / 管 4px / すき間と受け
HG = [f"rgba(255,61,90,{.42 * (1 - i / 7) ** 1.6:.3g})" for i in range(7)]   # 下の黒い面ににじむ光
HH = D + len(HB) + len(HG)


def hpoly(t, b, fill):
    up = [(x, t + D - y) for x, y in CURVE]
    dn = [(x, b + D - y) for x, y in reversed(CURVE)] if b is not None else [(W, D + len(HB)), (0, D + len(HB))]
    return f'<polygon fill="{fill}" points="' + " ".join(f"{x:g},{y:g}" for x, y in up + dn) + '"/>'


def hend(flip):
    """ヘッダーの線の端。下のバーを上下逆にした形で、D だけ上がる"""
    g = f' transform="matrix(-1 0 0 1 {W} 0)"' if flip else ""
    s = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{HH}"><defs><linearGradient id="d"><stop stop-color="#140005" stop-opacity=".5"/>'
         f'<stop offset="1" stop-color="#140005" stop-opacity="0"/></linearGradient></defs><g{g}>') + hpoly(.5, None, "#191b22")
    n = len(HB)
    s += "".join(hpoly(n + i, n + i + 1, c) for i, c in enumerate(HG)) + "".join(hpoly(i, n, c) for i, c in enumerate(HB)) + hpoly(1, n, "url(#d)")
    return 'url("data:image/svg+xml,' + quote(s + "</g></svg>", safe=" =:/,.()-;").replace("'", "%27") + '")'


def hmid():
    return "linear-gradient(180deg,transparent 0 %dpx,%s)" % (D, ",".join(f"{c} {D + i}px {D + i + 1}px" for i, c in enumerate(HB + HG)))


HEAD = "body.th-wl #hud,#club .cabm.cabm .cab-disp>.cab-hud"
CLUB = "#club .cabm.cpaper.cabm .cab-disp::after"
ENDS = f"{W}px {H}px,{W}px {H}px"
CSS = [
    MARK + f"(→docs/65 §65.20。tools/gen_ledbar.py の生成物): 上から、ベゼルの溝 / 光る管 4px / 一段下がった受け 6px / 盤面へ落ちる影。両端 {W}px は1段折れて {D}px 下がる */",
    f"body.th-wl #deck,#club .cabm.cpaper{{--lel:{end(False)};--ler:{end(True)};--lem:{mid()}}}",
    f"body.th-wl #deck::before,{CLUB}{{height:{H}px;box-shadow:none;background:var(--lel),var(--ler),var(--lem);background-position:0 0,100% 0,{W}px 0;background-size:{ENDS},calc(100% - {2 * W}px) {H}px;background-repeat:no-repeat}}",
    f"body.th-wl #deck::before{{top:-{A}px}} {CLUB}{{bottom:-{H - A}px;pointer-events:none}}",
    f"#club .cabm.cpaper.cabm:is(.stepin,.stepback) .cab-disp::after{{background:var(--lel),var(--ler),linear-gradient(90deg,transparent 40%,#fff 50%,transparent 60%),var(--lem);background-size:{ENDS},250% 4px,calc(100% - {2 * W}px) {H}px;background-repeat:no-repeat;background-position:0 0,100% 0,0 {A}px,{W}px 0;animation-name:ledRun2}}",
    f"@keyframes ledRun2{{from{{background-position:0 0,100% 0,100% {A}px,{W}px 0}}}}",
    f"body.th-wl #deck{{box-shadow:0 -1px 0 #050608,0 -2px 0 #41444e;overflow:clip;overflow-clip-margin:{A}px}}   /* 帯の上側は盤面の外へ出る。切り取りの余白が効かないブラウザでも溝は残る */",
    f"body.th-wl #deck #bench .lbl,body.th-wl #club .cabm .cab-deck .sq-2col .sq-side .sq-bench .lbl{{top:7px!important}} body.th-wl #deck #insTags{{top:{D + B + 3}px!important}}",
    f"/* ヘッダーの下の線も同じ光の管に(→docs/65 §65.20)。両端は下のバーと上下逆に、D だけ上がる */",
    f"{HEAD}{{position:relative;z-index:1;overflow:visible;box-shadow:none!important}}",
    f"{HEAD.replace(',', '::after,')}::after{{content:\"\";position:absolute;left:0;right:0;top:{42 - D}px;height:{HH}px;pointer-events:none;background:{hend(False)} 0 0/{W}px {HH}px no-repeat,{hend(True)} 100% 0/{W}px {HH}px no-repeat,{hmid()} {W}px 0/calc(100% - {2 * W}px) {HH}px no-repeat}}",
    "body.th-wl #hud :is(.clk,.mu),#club .cabm.cabm .cab-disp>.cab-hud :is(.clk,.mu){transform:translateY(-3px)}",
]
p = pathlib.Path(__file__).resolve().parent.parent / "src/css/turf.css"
s = open(p, encoding="utf8", newline="").read()
nl = "\r\n" if "\r\n" in s else "\n"
open(p, "w", encoding="utf8", newline="").write(s[:s.index(MARK)] + nl.join(CSS) + nl)
