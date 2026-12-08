"""BuildMate: PC hardware price comparison and PC builder for Mongolia.

Run with:  streamlit run app.py
Data comes from data/all_products.csv (created by scraping.ipynb).
"""
import html
import json
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="BuildMate",
    page_icon="🖥️",
    layout="wide",
    initial_sidebar_state="collapsed",
)

DATA_FILE = Path(__file__).parent / "data" / "all_products.csv"
PAGES = ["Home", "Products", "PC Builder", "Price Comparison", "About"]
STORES = ["UTech", "TGNM Systems", "CorePC", "x86", "Hitech"]
COLS = ["store", "product_id", "name", "original_category", "standard_category",
        "price", "currency", "brand", "product_url", "image_url",
        "availability", "last_updated"]

# PC Builder slots -> standard categories that can fill them
SLOTS = {
    "CPU": ["CPU"],
    "GPU": ["GPU"],
    "Motherboard": ["Motherboard"],
    "RAM": ["RAM"],
    "Storage": ["SSD", "HDD"],
    "PSU": ["Power Supply"],
    "Case": ["PC Case"],
    "Cooling": ["CPU Cooler", "Liquid Cooling"],
}

# Desk setup items shown in the 3D scene (optional)
EXTRA_SLOTS = {
    "Monitor": ["Monitor"],
    "Keyboard": ["Keyboard"],
    "Mouse": ["Mouse"],
    "Mousepad": ["Mousepad"],
    "Headset": ["Headset"],
    "Speakers": ["Speaker"],
    "Webcam": ["Webcam"],
    "Chair": ["Gaming Chair"],
}
ASSETS = Path(__file__).parent / "assets"

# Categories shown in "Additional Products" (everything that is not a core PC part)
CORE_CATEGORIES = {c for cats in SLOTS.values() for c in cats}

# ---------------------------------------------------------------- styling
CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&family=Manrope:wght@400;500;600;700&display=swap');
:root{--bg:#0f1115;--surface:#171a21;--surface2:#1d212a;--line:#272c37;--text:#eef1f6;
--muted:#9aa3b5;--blue:#2f80ff;--purple:#8a5cf6;--green:#22c55e;--red:#ef4444;--amber:#f59e0b;}
html, body, .stApp, .stApp * {font-family:'Manrope',system-ui,sans-serif;}
h1,h2,h3,h4,.bm-logo,.bm-price{font-family:'Sora',system-ui,sans-serif !important;}
.stApp{background:radial-gradient(1100px 480px at 88% -8%, rgba(47,128,255,.16), transparent 60%),
radial-gradient(900px 480px at -5% 0%, rgba(138,92,246,.12), transparent 55%), var(--bg);color:var(--text);}
header[data-testid="stHeader"], footer, #MainMenu, [data-testid="stToolbar"], [data-testid="stDecoration"]{display:none !important;}
.block-container{max-width:1240px;padding:1rem 1.25rem 4rem;}
h1,h2,h3{letter-spacing:-.02em;color:var(--text);}
a{color:var(--blue);text-decoration:none;}
a:hover{text-decoration:underline;}

/* navigation */
.bm-logo{font-size:1.45rem;font-weight:700;letter-spacing:-.03em;padding-top:.35rem;
background:linear-gradient(90deg,var(--blue),var(--purple));-webkit-background-clip:text;background-clip:text;color:transparent;}
div[data-testid="stRadio"] > label{display:none;}
div[data-testid="stRadioGroup"], div[role="radiogroup"]{gap:.2rem;flex-wrap:wrap;justify-content:center;}
label[data-testid="stRadioOption"], div[data-testid="stRadio"] label[data-baseweb="radio"]{padding:.45rem .9rem;border-radius:10px;
cursor:pointer;margin:0;border-bottom:2px solid transparent;transition:background .15s;}
label[data-testid="stRadioOption"]:hover, div[data-testid="stRadio"] label[data-baseweb="radio"]:hover{background:var(--surface2);}
label[data-testid="stRadioOption"] > div > div:first-child, div[data-testid="stRadio"] label[data-baseweb="radio"] > div:first-child{display:none !important;}
label[data-testid="stRadioOption"][data-selected="true"], label[data-testid="stRadioOption"]:has(input:checked),
div[data-testid="stRadio"] label[data-baseweb="radio"]:has(input:checked){background:rgba(47,128,255,.16);border-bottom-color:var(--blue);}
label[data-testid="stRadioOption"] p, div[data-testid="stRadio"] label[data-baseweb="radio"] p{font-weight:600;font-size:.95rem;white-space:nowrap;}
.bm-cart{display:inline-flex;align-items:center;gap:.4rem;border:1px solid var(--line);background:var(--surface);
border-radius:10px;padding:.5rem .8rem;color:var(--text);font-weight:600;font-size:.9rem;white-space:nowrap;}
.bm-cart b{background:var(--blue);color:#fff;border-radius:999px;padding:0 .45rem;font-size:.75rem;line-height:1.35rem;}
.bm-navline{border-bottom:1px solid var(--line);margin:.4rem 0 1.6rem;}

/* inputs and buttons */
div[data-baseweb="input"], div[data-baseweb="select"] > div, div[data-baseweb="base-input"]{background:var(--surface) !important;border-radius:10px !important;}
div[data-testid="stButton"], div.stButton{width:100% !important;}
div[data-testid="stElementContainer"]:has(> div[data-testid="stButton"]){width:100% !important;}
div[data-testid="stButton"] button, div.stButton > button{width:100%;border-radius:10px;border:1px solid var(--line);
background:var(--surface);color:var(--text);font-weight:600;transition:border-color .15s, background .15s;}
div[data-testid="stButton"] button:hover, div.stButton > button:hover{border-color:var(--blue);background:var(--surface2);color:#fff;}
div[data-testid="stButton"] button[data-testid="stBaseButton-primary"], div.stButton > button[kind="primary"]{
background:linear-gradient(90deg,var(--blue),var(--purple));border:0;color:#fff;padding:.6rem 1rem;}
div[data-testid="stButton"] button[data-testid="stBaseButton-primary"]:hover, div.stButton > button[kind="primary"]:hover{filter:brightness(1.12);}
:focus-visible{outline:2px solid var(--blue) !important;outline-offset:2px;}

/* hero */
.bm-hero h1{font-size:clamp(2.2rem,5vw,3.7rem);line-height:1.05;margin:.2rem 0 1rem;font-weight:700;}
.bm-hero p{color:var(--muted);font-size:1.08rem;line-height:1.6;max-width:34rem;margin-bottom:1.2rem;}
.bm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.8rem;margin:1.6rem 0 .5rem;}
.bm-stat{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:.9rem 1rem;}
.bm-stat b{display:block;font-family:'Sora',sans-serif;font-size:1.5rem;}
.bm-stat span{color:var(--muted);font-size:.85rem;}
.bm-h2{font-size:1.5rem;font-weight:700;margin:2.4rem 0 .3rem;}
.bm-sub{color:var(--muted);margin-bottom:1rem;}

/* cards */
.bm-card{background:var(--surface);border:1px solid var(--line);border-radius:16px;overflow:hidden;
transition:border-color .15s, transform .15s;margin-bottom:.5rem;}
.bm-card:hover{border-color:rgba(47,128,255,.7);transform:translateY(-2px);}
.bm-img{aspect-ratio:4/3;background:#fff;display:flex;align-items:center;justify-content:center;}
.bm-img img{width:100%;height:100%;object-fit:contain;padding:.6rem;}
.bm-img.empty, .bm-cat.empty{background:linear-gradient(135deg,var(--surface2),#14171d);}
.bm-noimg{color:#6f7788;font-size:.85rem;}
.bm-cat .bm-noimg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:none;padding:0;}
.bm-body{padding:.85rem .95rem 1rem;}
.bm-meta{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;font-size:.78rem;margin-bottom:.35rem;}
.bm-meta b{color:var(--text);}
.bm-meta span{color:var(--muted);}
.bm-name{font-weight:600;font-size:.95rem;line-height:1.35;height:2.7em;overflow:hidden;display:-webkit-box;
-webkit-line-clamp:2;-webkit-box-orient:vertical;margin-bottom:.5rem;color:var(--text);}
.bm-price{font-size:1.2rem;font-weight:700;margin-bottom:.4rem;}
.bm-row{display:flex;justify-content:space-between;align-items:center;gap:.5rem;font-size:.82rem;color:var(--muted);}
.badge{display:inline-block;border-radius:999px;padding:.12rem .55rem;font-size:.72rem;font-weight:700;}
.b-ok{background:rgba(34,197,94,.15);color:#4ade80;}
.b-no{background:rgba(239,68,68,.15);color:#f87171;}
.b-unk{background:rgba(154,163,181,.15);color:var(--muted);}
.b-best{background:var(--green);color:#04210f;}

/* categories */
.bm-cat{position:relative;border-radius:16px;overflow:hidden;border:1px solid var(--line);aspect-ratio:16/10;background:#fff;margin-bottom:.5rem;}
.bm-cat img{width:100%;height:100%;object-fit:contain;padding:1rem 1rem 3rem;}
.bm-cat div{position:absolute;left:0;right:0;bottom:0;padding:.7rem .95rem;background:linear-gradient(0deg,rgba(15,17,21,.95),rgba(15,17,21,.7));}
.bm-cat b{display:block;font-family:'Sora',sans-serif;}
.bm-cat span{font-size:.8rem;color:var(--muted);}

/* feature and retailer cards */
.bm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:.9rem;}
.bm-box{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:1.1rem 1.15rem;}
.bm-box h4{margin:0 0 .35rem;font-size:1.02rem;}
.bm-box p{margin:0;color:var(--muted);font-size:.9rem;line-height:1.5;}
.bm-box .big{font-family:'Sora',sans-serif;font-size:1.3rem;font-weight:700;}

/* tables */
.bm-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:14px;margin-bottom:1rem;}
table.bm-table{width:100%;border-collapse:collapse;min-width:640px;}
.bm-table th{text-align:left;font-size:.8rem;color:var(--muted);font-weight:600;padding:.7rem .9rem;background:var(--surface);border-bottom:1px solid var(--line);}
.bm-table td{padding:.7rem .9rem;border-bottom:1px solid var(--line);vertical-align:middle;font-size:.92rem;}
.bm-table tr:last-child td{border-bottom:0;}
.bm-table tr.best td{background:rgba(34,197,94,.07);}
.bm-thumb{width:54px;height:54px;border-radius:8px;background:#fff;flex:none;object-fit:contain;display:block;}
.bm-prodcell{display:flex;gap:.7rem;align-items:center;min-width:240px;}

/* builder */
.bm-slot{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:.65rem .85rem;margin-bottom:.3rem;}
.bm-slot.done{border-color:rgba(47,128,255,.6);}
.bm-slot h4{margin:0 0 .35rem;font-size:.92rem;}
.bm-slotbody{display:flex;gap:.8rem;align-items:center;min-height:0;}
.bm-slotbody .bm-thumb{flex:none;}
.bm-slotname{font-size:.88rem;line-height:1.35;font-weight:600;}
.bm-slotmeta{font-size:.8rem;color:var(--muted);}
.bm-empty{color:var(--muted);font-size:.88rem;}
.bm-summary{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:1.1rem 1.15rem;}
.bm-summary h3{margin:0 0 .8rem;font-size:1.15rem;}
.bm-line{display:flex;justify-content:space-between;gap:.8rem;font-size:.88rem;padding:.35rem 0;border-bottom:1px dashed var(--line);}
.bm-line span:first-child{color:var(--muted);}
.bm-total{display:flex;justify-content:space-between;align-items:baseline;margin:.9rem 0 .6rem;}
.bm-total b{font-family:'Sora',sans-serif;font-size:1.5rem;}
.bm-bar{height:8px;background:var(--surface2);border-radius:999px;overflow:hidden;margin:.3rem 0 .8rem;}
.bm-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--blue),var(--purple));border-radius:999px;}
.bm-bar.over i{background:var(--red);}
.bm-note{font-size:.84rem;line-height:1.45;padding:.45rem .6rem;border-radius:10px;margin:.3rem 0;}
.n-ok{background:rgba(34,197,94,.1);color:#86efac;}
.n-warn{background:rgba(239,68,68,.12);color:#fca5a5;}
.n-info{background:rgba(154,163,181,.1);color:var(--muted);}
.bm-banner{border:1px solid rgba(245,158,11,.4);background:rgba(245,158,11,.08);color:#fcd34d;border-radius:12px;padding:.7rem .9rem;font-size:.88rem;margin-bottom:1rem;}
.bm-foot{margin-top:3rem;padding-top:1.2rem;border-top:1px solid var(--line);color:var(--muted);font-size:.83rem;}

/* 3D viewer column stays in view while you pick parts (wide screens only) */
@media (min-width: 993px){
  div[data-testid="stColumn"]:has(.bm-sticky){position:sticky;top:.8rem;align-self:flex-start;height:fit-content;}
}
.bm-3dnote{color:var(--muted);font-size:.8rem;margin-top:.4rem;}
iframe{border:0;border-radius:16px;}

/* responsive: columns wrap on tablets, stack on phones */
@media (max-width: 992px){
  div[data-testid="stHorizontalBlock"]{flex-wrap:wrap !important;gap:.8rem !important;}
  div[data-testid="stColumn"], div[data-testid="column"]{min-width:calc(50% - .8rem) !important;flex:1 1 calc(50% - .8rem) !important;}
}
@media (max-width: 640px){
  .block-container{padding:.6rem .8rem 3rem;}
  div[data-testid="stColumn"], div[data-testid="column"]{min-width:100% !important;flex:1 1 100% !important;}
}
@media (prefers-reduced-motion: reduce){ .bm-card{transition:none;} }
</style>
"""

# ---------------------------------------------------------------- helpers
esc = html.escape

STOPWORDS = {"card", "cards", "graphics", "graphic", "processor", "desktop", "cpu", "gpu", "the", "with", "and"}


def fmt_price(p):
    return "Price unavailable" if pd.isna(p) else f"{p:,.0f}₮"


def match_key(name):
    tokens = [t for t in re.findall(r"[a-z0-9]+", str(name).lower()) if t not in STOPWORDS]
    return " ".join(sorted(set(tokens)))


@st.cache_data(show_spinner="Loading products…")
def load_data(file_stamp=0.0):
    """file_stamp is the CSV modified time. When the notebook saves new data, the cache refreshes by itself."""
    if not DATA_FILE.exists():
        return pd.DataFrame(columns=COLS + ["uid", "match_key"])
    df = pd.read_csv(DATA_FILE)
    for c in COLS:
        if c not in df.columns:
            df[c] = None
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df["brand"] = df["brand"].fillna("Unknown").astype(str)
    df["standard_category"] = df["standard_category"].fillna("Other").astype(str)
    df["availability"] = df["availability"].fillna("Unknown").astype(str)
    df["image_url"] = df["image_url"].fillna("").astype(str)
    df["product_url"] = df["product_url"].fillna("").astype(str)
    df["name"] = df["name"].fillna("").astype(str)
    df = df[df["name"].str.strip() != ""].reset_index(drop=True)
    df["uid"] = df.index.astype(str)
    df["match_key"] = df["name"].map(match_key)
    return df


def availability_badge(a):
    if a == "In stock":
        return '<span class="badge b-ok">In stock</span>'
    if a == "Out of stock":
        return '<span class="badge b-no">Out of stock</span>'
    return '<span class="badge b-unk">Unknown</span>'


def image_html(url, cls=""):
    if url:
        return f'<img src="{esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" class="{cls}">'
    return '<div class="bm-noimg">No image</div>'


def product_card_html(r):
    link = f'<a href="{esc(r["product_url"])}" target="_blank" rel="noopener">View at store</a>' if r["product_url"] else ""
    return (
        '<div class="bm-card">'
        f'<div class="bm-img{"" if r["image_url"] else " empty"}">{image_html(r["image_url"])}</div>'
        '<div class="bm-body">'
        f'<div class="bm-meta"><b>{esc(r["brand"])}</b><span>{esc(r["standard_category"])}</span></div>'
        f'<div class="bm-name" title="{esc(r["name"])}">{esc(r["name"])}</div>'
        f'<div class="bm-price">{fmt_price(r["price"])}</div>'
        f'<div class="bm-row"><span>{esc(r["store"])}</span>{availability_badge(r["availability"])}</div>'
        f'<div class="bm-row" style="margin-top:.4rem">{link}</div>'
        '</div></div>'
    )


def toggle_compare(uid):
    cl = st.session_state.compare
    if uid in cl:
        cl.remove(uid)
    elif len(cl) >= 6:
        st.toast("Compare list is full (6 items). Remove one first.")
    else:
        cl.append(uid)


def go(page, **state):
    """Button callback: switch page and optionally preset filters."""
    st.session_state.nav = page
    for k, v in state.items():
        st.session_state[k] = v


def search_submit(src_key):
    q = st.session_state.get(src_key, "").strip()
    if q:
        st.session_state.nav = "Products"
        st.session_state.f_q = q


def render_grid(records, prefix, ncols=4):
    for i in range(0, len(records), ncols):
        cols = st.columns(ncols)
        for col, r in zip(cols, records[i:i + ncols]):
            with col:
                st.markdown(product_card_html(r), unsafe_allow_html=True)
                added = r["uid"] in st.session_state.compare
                st.button("✓ In compare list" if added else "Compare", key=f"{prefix}_{r['uid']}",
                          on_click=toggle_compare, args=(r["uid"],))


def comparison_table_html(records):
    priced = [r for r in records if not pd.isna(r["price"])]
    in_stock = [r for r in priced if r["availability"] != "Out of stock"]
    pool = in_stock or priced
    best = min((r["price"] for r in pool), default=None)
    rows = ""
    for r in sorted(records, key=lambda x: (pd.isna(x["price"]), x["price"] if not pd.isna(x["price"]) else 0)):
        is_best = best is not None and not pd.isna(r["price"]) and r["price"] == best and r in pool
        if pd.isna(r["price"]) or best is None:
            diff = "—"
        elif is_best:
            diff = '<span class="badge b-best">Cheapest</span>'
        else:
            d = r["price"] - best
            diff = f'+{d:,.0f}₮ (+{d / best * 100:.0f}%)'
        rows += (
            f'<tr class="{"best" if is_best else ""}">'
            f'<td><div class="bm-prodcell">{image_html(r["image_url"], "bm-thumb")}'
            f'<div><div style="font-weight:600">{esc(r["name"])}</div>'
            f'<a href="{esc(r["product_url"])}" target="_blank" rel="noopener" style="font-size:.8rem">Open store page</a></div></div></td>'
            f'<td>{esc(r["store"])}</td><td><b>{fmt_price(r["price"])}</b></td>'
            f'<td>{availability_badge(r["availability"])}</td><td>{diff}</td></tr>'
        )
    return ('<div class="bm-wrap"><table class="bm-table"><thead><tr><th>Product</th><th>Retailer</th>'
            '<th>Price</th><th>Availability</th><th>Price difference</th></tr></thead>'
            f'<tbody>{rows}</tbody></table></div>')


# ---------------------------------------------------------------- 3D viewer
@lru_cache(maxsize=1)
def _viewer_assets():
    tpl = (ASSETS / "viewer.html").read_text(encoding="utf-8")
    js = "".join(f"<script>{(ASSETS / f).read_text(encoding='utf-8')}</script>"
                 for f in ("three.min.js", "OrbitControls.js", "viewer.js"))
    return tpl, js


def viewer_html(cfg, hero=False):
    """One self-contained HTML page: three.js + our viewer + the build as JSON."""
    tpl, js = _viewer_assets()
    data = json.dumps(cfg, ensure_ascii=False).replace("<", "\\u003c")   # keeps product names from breaking the script tag
    return (tpl.replace("{{MODE_CLASS}}", "hero" if hero else "")
               .replace("{{CONFIG}}", data).replace("{{SCRIPTS}}", js))


def show_viewer(html_page, height):
    """st.iframe on current Streamlit; falls back to the older components.html."""
    if hasattr(st, "iframe"):
        st.iframe(html_page, height=height)
    else:
        components.html(html_page, height=height)


def part_json(r):
    return {"name": r["name"], "store": r["store"], "category": r["standard_category"],
            "price": None if pd.isna(r["price"]) else int(r["price"]), "url": r["product_url"]}


# Illustration for the Home page. These names only decide the shapes in the picture.
HERO_CFG = {
    "mode": "hero", "rgb": "#2f80ff", "autorotate": True,
    "parts": {
        "CPU": {"name": "Ryzen 7", "category": "CPU"},
        "GPU": {"name": "RTX 5070", "category": "GPU"},
        "Motherboard": {"name": "B650 AM5 DDR5", "category": "Motherboard"},
        "RAM": {"name": "32GB (2x16GB) DDR5 RGB", "category": "RAM"},
        "Storage": {"name": "1TB NVMe", "category": "SSD"},
        "PSU": {"name": "750W", "category": "Power Supply"},
        "Case": {"name": "Black mid tower", "category": "PC Case"},
        "Cooling": {"name": "360mm AIO", "category": "Liquid Cooling"},
    },
    "extras": {"Monitor": {"name": "27 inch"}, "Keyboard": {"name": "TKL"}},
}


# ---------------------------------------------------------------- compatibility (parsed from product names only)
AM4_CHIPSETS = r"a320|a520|b350|b450|b550|x370|x470|x570"
AM5_CHIPSETS = r"a620|b650e?|x670e?|b840|b850|x870e?"
LGA1700_CHIPSETS = r"h610|b660|h670|z690|b760|h770|z790"
LGA1851_CHIPSETS = r"z890|b860|h810|w880"
LGA1200_CHIPSETS = r"h410|b460|h470|z490|h510|b560|h570|z590"
LGA1151_CHIPSETS = r"h110|b150|h170|z170|b250|h270|z270|h310|b360|h370|z370|b365|z390"


def _norm_socket(s):
    return re.sub(r"[\s\-]", "", s.upper())


def cpu_socket(name):
    n = name.lower()
    m = re.search(r"\b(am4|am5|lga\s?-?(?:1700|1851|1200|1151|1150))\b", n)
    if m:
        return _norm_socket(m.group(1))
    m = re.search(r"ryzen\s*\d\s*[- ]?\s*(\d{4,5})", n)
    if m:
        series = int(m.group(1)[0])
        return "AM5" if series >= 7 else "AM4"
    if re.search(r"core\s*ultra", n):
        return "LGA1851"
    m = re.search(r"i[3579][- ]?(\d{4,5})", n)
    if m:
        num = m.group(1)
        gen = int(num[:2]) if len(num) == 5 else int(num[0])
        if gen >= 12:
            return "LGA1700"
        if gen in (10, 11):
            return "LGA1200"
        if 6 <= gen <= 9:
            return "LGA1151"
    return None


def board_socket(name):
    n = name.lower()
    m = re.search(r"\b(am4|am5|lga\s?-?(?:1700|1851|1200|1151|1150))\b", n)
    if m:
        return _norm_socket(m.group(1))
    for sock, pat in (("AM4", AM4_CHIPSETS), ("AM5", AM5_CHIPSETS), ("LGA1700", LGA1700_CHIPSETS),
                      ("LGA1851", LGA1851_CHIPSETS), ("LGA1200", LGA1200_CHIPSETS), ("LGA1151", LGA1151_CHIPSETS)):
        if re.search(rf"(?<![a-z0-9])({pat})(?![0-9])", n):
            return sock
    return None


def ddr_type(name):
    m = re.search(r"ddr\s?([345])", name.lower())
    return f"DDR{m.group(1)}" if m else None


def psu_watts(name):
    m = re.search(r"(\d{3,4})\s?w\b", name.lower())
    return int(m.group(1)) if m else None


def compat_checks(sel):
    """Return a list of (level, message). Only claims what the product names actually state."""
    out = []
    cpu, mb, ram = sel.get("CPU"), sel.get("Motherboard"), sel.get("RAM")
    if cpu and mb:
        cs, ms = cpu_socket(cpu["name"]), board_socket(mb["name"])
        if cs and ms:
            if cs == ms:
                out.append(("ok", f"CPU and motherboard both use {cs}."))
            else:
                out.append(("warn", f"CPU looks like {cs} but the motherboard looks like {ms}. They will not fit."))
        else:
            out.append(("info", "Could not read the CPU or motherboard socket from the product names, so socket fit is not verified."))
    if ram and mb:
        rt, mt = ddr_type(ram["name"]), ddr_type(mb["name"])
        if rt and mt:
            if rt == mt:
                out.append(("ok", f"RAM and motherboard are both {rt}."))
            else:
                out.append(("warn", f"RAM is {rt} but the motherboard is listed as {mt}."))
        else:
            out.append(("info", "The memory type (DDR4/DDR5) is not stated in both listings, so RAM compatibility is not verified."))
    if sel.get("PSU"):
        w = psu_watts(sel["PSU"]["name"])
        if w:
            out.append(("info", f"PSU is listed as {w}W. Power needs are not checked because listings do not state GPU/CPU power draw."))
    out.append(("info", "Cooler fit, case size and GPU length are not checked. Listings do not include those specs."))
    return out


# ---------------------------------------------------------------- page chrome
def render_nav(df):
    st.session_state.setdefault("nav", "Home")
    c_logo, c_nav, c_search, c_cart = st.columns([1.2, 4.2, 2.2, 1])
    with c_logo:
        st.markdown('<div class="bm-logo">BuildMate</div>', unsafe_allow_html=True)
    with c_nav:
        st.radio("Navigate", PAGES, key="nav", horizontal=True, label_visibility="collapsed")
    with c_search:
        st.text_input("Search", key="g_q", placeholder="Search products", label_visibility="collapsed",
                      on_change=search_submit, args=("g_q",))
    with c_cart:
        count = sum(1 for v in st.session_state.build.values() if v)
        st.markdown(f'<div class="bm-cart">🛒 Cart <b>{count}</b></div>', unsafe_allow_html=True)
    st.markdown('<div class="bm-navline"></div>', unsafe_allow_html=True)


def empty_state(title, text):
    st.markdown(f'<div class="bm-box" style="text-align:center;padding:2rem"><h4>{esc(title)}</h4><p>{esc(text)}</p></div>',
                unsafe_allow_html=True)


def sample_banner(df):
    if "source" in df.columns and (df["source"] == "seed").any():
        st.markdown('<div class="bm-banner">You are viewing a small sample dataset made from a few real listings. '
                    'Run scraping.ipynb to replace it with the full scraped catalog. Prices may be out of date.</div>',
                    unsafe_allow_html=True)


# ---------------------------------------------------------------- pages
def page_home(df):
    sample_banner(df)
    left, right = st.columns([1.05, 1], gap="large")
    with left:
        st.markdown(
            '<div class="bm-hero"><h1>Build Your Perfect Setup.</h1>'
            "<p>Compare PC hardware prices across Mongolia's computer stores, find the cheapest option, "
            "and put together a full build with a live total.</p></div>", unsafe_allow_html=True)
        st.text_input("Search products", key="h_q", placeholder="Search CPUs, graphics cards, monitors…",
                      label_visibility="collapsed", on_change=search_submit, args=("h_q",))
        b1, b2 = st.columns(2)
        b1.button("Explore Products", type="primary", on_click=go, args=("Products",), key="cta1")
        b2.button("Start Building", on_click=go, args=("PC Builder",), key="cta2")
    with right:
        show_viewer(viewer_html(HERO_CFG, hero=True), 430)

    if df.empty:
        empty_state("No products yet",
                    "Run scraping.ipynb to collect products. It saves data/all_products.csv, then refresh this page.")
        return

    last = pd.to_datetime(df["last_updated"], errors="coerce").max()
    st.markdown(
        '<div class="bm-stats">'
        f'<div class="bm-stat"><b>{len(df):,}</b><span>products</span></div>'
        f'<div class="bm-stat"><b>{df["store"].nunique()}</b><span>retailers</span></div>'
        f'<div class="bm-stat"><b>{df["standard_category"].nunique()}</b><span>categories</span></div>'
        f'<div class="bm-stat"><b>{"—" if pd.isna(last) else last.strftime("%Y-%m-%d")}</b><span>last updated</span></div>'
        '</div>', unsafe_allow_html=True)

    # popular categories
    st.markdown('<div class="bm-h2">Popular categories</div><div class="bm-sub">Jump straight to what you need.</div>',
                unsafe_allow_html=True)
    counts = df[df["standard_category"] != "Other"]["standard_category"].value_counts().head(6)
    cols = st.columns(3)
    for i, (cat, n) in enumerate(counts.items()):
        sub = df[(df["standard_category"] == cat) & (df["image_url"] != "")].sort_values("price", ascending=False)
        img = sub.iloc[0]["image_url"] if len(sub) else ""
        with cols[i % 3]:
            st.markdown(f'<div class="bm-cat{"" if img else " empty"}">{image_html(img)}<div><b>{esc(cat)}</b><span>{n:,} products</span></div></div>',
                        unsafe_allow_html=True)
            st.button(f"Browse {cat}", key=f"cat_{i}", on_click=go, args=("Products",), kwargs={"f_cat": [cat]})

    # featured
    st.markdown('<div class="bm-h2">Featured products</div><div class="bm-sub">A pick from each of the biggest categories.</div>',
                unsafe_allow_html=True)
    featured = []
    for cat in counts.index[:4]:
        sub = df[(df["standard_category"] == cat) & (df["image_url"] != "") & df["price"].notna()
                 & (df["availability"] != "Out of stock")].sort_values("price")
        if len(sub):
            featured.append(sub.iloc[len(sub) // 2].to_dict())
    if featured:
        render_grid(featured, "feat")
    else:
        empty_state("No featured products yet", "Featured products need an image and a price.")

    # retailers
    st.markdown('<div class="bm-h2">Retailers we compare</div><div class="bm-sub">Five Mongolian computer stores in one place.</div>',
                unsafe_allow_html=True)
    boxes = ""
    for s in STORES:
        sub = df[df["store"] == s]
        if len(sub):
            dom = sub["product_url"].map(lambda u: urlparse(u).netloc).replace("", pd.NA).dropna()
            domain = dom.mode().iloc[0] if len(dom) else ""
            boxes += (f'<div class="bm-box"><h4>{esc(s)}</h4><div class="big">{len(sub):,}</div>'
                      f'<p>products in {sub["standard_category"].nunique()} categories<br>{esc(domain)}</p></div>')
        else:
            boxes += f'<div class="bm-box"><h4>{esc(s)}</h4><p>No products collected yet.</p></div>'
    st.markdown(f'<div class="bm-grid">{boxes}</div>', unsafe_allow_html=True)

    # why
    st.markdown('<div class="bm-h2">Why BuildMate</div>', unsafe_allow_html=True)
    st.markdown(
        '<div class="bm-grid">'
        '<div class="bm-box"><h4>One price list</h4><p>See the same part at every store and spot the cheapest in seconds.</p></div>'
        '<div class="bm-box"><h4>Build with a live total</h4><p>Pick a CPU, GPU, board and more. The price updates as you go.</p></div>'
        '<div class="bm-box"><h4>Honest compatibility</h4><p>We warn about conflicts only when the product names state the specs.</p></div>'
        '<div class="bm-box"><h4>Made for Mongolia</h4><p>Local stores, prices in MNT, and stock status from each store.</p></div>'
        '</div>', unsafe_allow_html=True)


def page_products(df):
    st.markdown("## Products")
    sample_banner(df)
    if df.empty:
        empty_state("No products yet", "Run scraping.ipynb to create data/all_products.csv.")
        return

    cats = sorted(df["standard_category"].unique())
    brands = sorted(df["brand"].unique())
    stores = sorted(df["store"].unique())
    avails = sorted(df["availability"].unique())
    pmin = int(df["price"].min() // 10000 * 10000) if df["price"].notna().any() else 0
    pmax = int(-(-df["price"].max() // 10000) * 10000) if df["price"].notna().any() else 10000
    if pmax <= pmin:
        pmax = pmin + 10000

    st.session_state.setdefault("f_q", "")
    st.session_state.setdefault("f_cat", [])
    st.session_state.setdefault("f_brand", [])
    st.session_state.setdefault("f_store", [])
    st.session_state.setdefault("f_avail", [])
    st.session_state.setdefault("f_sort", "Price: low to high")
    st.session_state.setdefault("f_group", "All products")
    cur = st.session_state.get("f_price", (pmin, pmax))
    st.session_state["f_price"] = (max(pmin, min(cur[0], pmax)), min(pmax, max(cur[1], pmin)))
    for key, opts in (("f_cat", cats), ("f_brand", brands), ("f_store", stores), ("f_avail", avails)):
        st.session_state[key] = [v for v in st.session_state[key] if v in opts]

    fcol, gcol = st.columns([1, 3.2], gap="large")
    with fcol:
        st.markdown("#### Filters")
        st.text_input("Search", key="f_q", placeholder="Search name or brand")
        st.selectbox("Show", ["All products", "PC components", "Additional products"], key="f_group",
                     help="Additional products: peripherals, monitors, gaming gear, chairs, desks and accessories.")
        st.multiselect("Category", cats, key="f_cat")
        st.multiselect("Brand", brands, key="f_brand")
        st.multiselect("Retailer", stores, key="f_store")
        st.multiselect("Availability", avails, key="f_avail")
        st.slider("Price range (₮)", pmin, pmax, key="f_price", step=10000)
        st.selectbox("Sort by", ["Price: low to high", "Price: high to low", "Name A–Z"], key="f_sort")

    f = df
    q = st.session_state.f_q.strip().lower()
    if q:
        hay = (f["name"] + " " + f["brand"] + " " + f["standard_category"]).str.lower()
        for tok in q.split():
            f = f[hay.loc[f.index].str.contains(re.escape(tok))]
    if st.session_state.f_group == "PC components":
        f = f[f["standard_category"].isin(CORE_CATEGORIES)]
    elif st.session_state.f_group == "Additional products":
        f = f[~f["standard_category"].isin(CORE_CATEGORIES)]
    if st.session_state.f_cat:
        f = f[f["standard_category"].isin(st.session_state.f_cat)]
    if st.session_state.f_brand:
        f = f[f["brand"].isin(st.session_state.f_brand)]
    if st.session_state.f_store:
        f = f[f["store"].isin(st.session_state.f_store)]
    if st.session_state.f_avail:
        f = f[f["availability"].isin(st.session_state.f_avail)]
    lo, hi = st.session_state.f_price
    if (lo, hi) != (pmin, pmax):
        f = f[f["price"].between(lo, hi)]
    sort = st.session_state.f_sort
    if sort == "Price: low to high":
        f = f.sort_values("price", na_position="last")
    elif sort == "Price: high to low":
        f = f.sort_values("price", ascending=False, na_position="last")
    else:
        f = f.sort_values("name", key=lambda s: s.str.lower())

    with gcol:
        per_page = 24
        pages = max(1, -(-len(f) // per_page))
        top_a, top_b = st.columns([3, 1])
        top_a.markdown(f"**{len(f):,}** products found")
        page = top_b.number_input("Page", 1, pages, 1, key="f_page") if pages > 1 else 1
        if f.empty:
            empty_state("No products match these filters", "Try removing a filter or widening the price range.")
        else:
            chunk = f.iloc[(page - 1) * per_page: page * per_page].to_dict("records")
            render_grid(chunk, "cat", ncols=3)
            if pages > 1:
                st.caption(f"Page {page} of {pages}")
        n = len(st.session_state.compare)
        if n:
            st.button(f"Open comparison ({n} selected)", type="primary", on_click=go, args=("Price Comparison",), key="to_cmp")


def page_compare(df):
    st.markdown("## Price Comparison")
    sample_banner(df)
    if df.empty:
        empty_state("No products yet", "Run scraping.ipynb to create data/all_products.csv.")
        return
    by_uid = {r["uid"]: r for r in df.to_dict("records")}
    t1, t2, t3 = st.tabs(["Compare list", "Search a product", "Best savings"])

    with t1:
        ids = [u for u in st.session_state.compare if u in by_uid]
        if not ids:
            empty_state("Your compare list is empty", "Press Compare on any product in the catalog to add it here.")
        else:
            st.markdown(comparison_table_html([by_uid[u] for u in ids]), unsafe_allow_html=True)
            st.button("Clear compare list", key="clear_cmp", on_click=lambda: st.session_state.compare.clear())

    with t2:
        q = st.text_input("Product", placeholder="e.g. Ryzen 7 7800X3D or RTX 5060", key="cmp_q")
        if q.strip():
            hay = (df["name"] + " " + df["brand"]).str.lower()
            m = df
            for tok in q.lower().split():
                m = m[hay.loc[m.index].str.contains(re.escape(tok))]
            if m.empty:
                empty_state("No matches", "Try fewer words or a different spelling.")
            else:
                multi = [g for _, g in m.groupby("match_key") if g["store"].nunique() > 1]
                single = m[~m["match_key"].isin([g["match_key"].iloc[0] for g in multi])]
                if multi:
                    st.markdown("#### Available at several retailers")
                    for g in multi[:15]:
                        st.markdown(f"**{esc(g['name'].iloc[0])}**")
                        st.markdown(comparison_table_html(g.to_dict("records")), unsafe_allow_html=True)
                if len(single):
                    st.markdown("#### Found at one retailer")
                    st.markdown(comparison_table_html(single.head(30).to_dict("records")), unsafe_allow_html=True)
                    if len(single) > 30:
                        st.caption(f"Showing 30 of {len(single)} results. Add more words to narrow down.")
                st.caption("Products are matched by name, so check the model before you buy.")

    with t3:
        groups = []
        for _, g in df.dropna(subset=["price"]).groupby("match_key"):
            if g["store"].nunique() > 1:
                avail = g[g["availability"] != "Out of stock"]
                pool = avail if avail["store"].nunique() > 1 else g
                groups.append((pool["price"].max() - pool["price"].min(), g))
        groups.sort(key=lambda x: -x[0])
        if not groups:
            empty_state("No matching products yet",
                        "Savings appear when the same product is listed by at least two retailers.")
        else:
            st.caption("Products with identical names at two or more retailers, sorted by how much you can save.")
            for saving, g in groups[:30]:
                with st.expander(f"{g['name'].iloc[0]}  |  save up to {saving:,.0f}₮  |  {g['store'].nunique()} retailers"):
                    st.markdown(comparison_table_html(g.to_dict("records")), unsafe_allow_html=True)


def slot_picker(slot, cats, df, by_uid, hide_oos):
    """One selection card + dropdown. Returns the chosen product (dict) or None."""
    build = st.session_state.build
    sub = df[df["standard_category"].isin(cats) & df["price"].notna()]
    if hide_oos:
        sub = sub[sub["availability"] != "Out of stock"]
    sub = sub.sort_values("price")
    options = [""] + sub["uid"].tolist()
    cur = build.get(slot, "")
    if cur and cur not in options and cur in by_uid:
        options.append(cur)
    if cur not in options:
        cur = ""
    r = by_uid.get(cur) if cur else None
    if r:
        body = (f'{image_html(r["image_url"], "bm-thumb")}<div><div class="bm-slotname">{esc(r["name"])}</div>'
                f'<div class="bm-slotmeta">{esc(r["store"])} · <b>{fmt_price(r["price"])}</b></div></div>')
    else:
        body = (f'<div class="bm-empty">Nothing selected · {len(sub)} options</div>' if len(sub)
                else f'<div class="bm-empty">No {esc(slot)} listings in the dataset yet.</div>')
    st.markdown(f'<div class="bm-slot {"done" if r else ""}"><h4>{esc(slot)}</h4>'
                f'<div class="bm-slotbody">{body}</div></div>', unsafe_allow_html=True)

    def fmt(u, _m=by_uid, _slot=slot):
        if u == "":
            return f"Select {_slot}"
        x = _m[u]
        return f'{x["name"][:60]} | {x["store"]} | {x["price"]:,.0f}₮'

    def on_pick(_slot=slot):
        st.session_state.build[_slot] = st.session_state[f"b_{_slot}"]

    if len(options) > 1:
        st.selectbox(slot, options, index=options.index(cur), format_func=fmt,
                     key=f"b_{slot}", on_change=on_pick, label_visibility="collapsed")
    return r


def build_summary_html(selected, extras, budget):
    total = sum(r["price"] for r in selected.values()) + sum(r["price"] for r in extras.values())
    done = len(selected)
    rows = [(s, selected[s]) for s in SLOTS if s in selected] + [(s, extras[s]) for s in EXTRA_SLOTS if s in extras]
    lines = "".join(f'<div class="bm-line"><span>{esc(s)}</span><span>{fmt_price(r["price"])}</span></div>'
                    for s, r in rows) or '<div class="bm-empty">No parts selected yet.</div>'
    over = total > budget
    pct_budget = min(100, total / budget * 100) if budget else 0
    checks = compat_checks(selected)
    warns = [c for c in checks if c[0] == "warn"]
    oks = [c for c in checks if c[0] == "ok"]
    status = "Issues found" if warns else "No conflicts in checked items" if oks else "Not enough parts to check"
    status_cls = "n-warn" if warns else "n-ok" if oks else "n-info"
    budget_note = f"Over budget by {total - budget:,.0f}₮" if over else f"{budget - total:,.0f}₮ left in budget"
    return (
        '<div class="bm-summary"><h3>Build summary</h3>'
        f'<div class="bm-row"><span>Core parts</span><span>{done} of {len(SLOTS)}</span></div>'
        f'<div class="bm-bar"><i style="width:{done / len(SLOTS) * 100:.0f}%"></i></div>'
        f'{lines}'
        f'<div class="bm-total"><span style="color:var(--muted)">Total</span><b>{fmt_price(total) if rows else "0₮"}</b></div>'
        f'<div class="bm-row"><span>Budget</span><span>{budget:,.0f}₮</span></div>'
        f'<div class="bm-bar {"over" if over else ""}"><i style="width:{pct_budget:.0f}%"></i></div>'
        f'<div class="bm-note {"n-warn" if over else "n-info"}">{budget_note}</div>'
        f'<div class="bm-note {status_cls}"><b>Compatibility:</b> {status}</div>'
        + "".join(f'<div class="bm-note n-{lvl}">{esc(msg)}</div>' for lvl, msg in checks)
        + '</div>')


def page_builder(df):
    st.markdown("## PC Builder")
    sample_banner(df)
    if df.empty:
        empty_state("No products yet", "Run scraping.ipynb to create data/all_products.csv.")
        return
    by_uid = {r["uid"]: r for r in df.to_dict("records")}
    hide_oos = st.toggle("Hide out-of-stock parts", value=True, key="hide_oos")

    left, right = st.columns([1.5, 1], gap="large")
    selected, extras = {}, {}
    with right:
        panel = st.container(height=640, border=False)      # scrolls on its own, next to the 3D view
    with panel:
        summary_box = st.container()
        st.markdown("#### Core parts")
        for slot, cats in SLOTS.items():
            r = slot_picker(slot, cats, df, by_uid, hide_oos)
            if r:
                selected[slot] = r
        with st.expander("Desk setup: monitor, keyboard, mouse and more"):
            st.caption("Optional. These appear on the desk in the 3D view and are added to the total.")
            for slot, cats in EXTRA_SLOTS.items():
                r = slot_picker(slot, cats, df, by_uid, hide_oos)
                if r:
                    extras[slot] = r

    with left:
        st.markdown('<div class="bm-sticky"></div>', unsafe_allow_html=True)
        cfg = {"mode": "builder", "rgb": "#2f80ff", "autorotate": False,
               "parts": {s: part_json(r) for s, r in selected.items()},
               "extras": {s: part_json(r) for s, r in extras.items()}}
        show_viewer(viewer_html(cfg), 640)
        st.markdown('<div class="bm-3dnote">Drag to rotate, scroll to zoom, click any part for details. '
                    'Shapes are approximations picked from the product name (size, fans, colour). They are not exact models.</div>',
                    unsafe_allow_html=True)

    with summary_box:
        budget = st.session_state.get("budget_val", 3_000_000)
        st.markdown(build_summary_html(selected, extras, budget), unsafe_allow_html=True)
        st.number_input("Estimated budget (₮)", min_value=0, step=100000, value=int(budget), key="budget_in",
                        on_change=lambda: st.session_state.__setitem__("budget_val", st.session_state.budget_in))

        def clear_build():
            st.session_state.build = {}
            for s in list(SLOTS) + list(EXTRA_SLOTS):
                st.session_state.pop(f"b_{s}", None)

        st.button("Clear build", on_click=clear_build, key="clear_build")


def page_about(df):
    st.markdown("## About BuildMate")
    st.markdown(
        '<div class="bm-grid">'
        '<div class="bm-box"><h4>What it is</h4><p>BuildMate helps people in Mongolia compare PC hardware and gaming gear '
        'across local stores and plan a complete build.</p></div>'
        '<div class="bm-box"><h4>Where the data comes from</h4><p>Product pages of UTech, TGNM Systems, CorePC, x86 and Hitech, '
        'collected with the scraping notebook. Prices and stock change, so always confirm at the store.</p></div>'
        '<div class="bm-box"><h4>The 3D view</h4><p>Your build is drawn as a procedural 3D model. Size, fan count, colour and cooler type are picked from the product name, so it is an approximation and not an exact model of the product.</p></div>'
        '<div class="bm-box"><h4>How compatibility works</h4><p>The builder reads sockets and memory types from product names. '
        'If the name does not state it, the builder says it could not verify, instead of guessing.</p></div>'
        '<div class="bm-box"><h4>Project status</h4><p>University project prototype. The cart icon shows how many build parts you picked. '
        'There is no online checkout.</p></div></div>', unsafe_allow_html=True)
    if not df.empty:
        extra = df[~df["standard_category"].isin(CORE_CATEGORIES)]["standard_category"].value_counts()
        if len(extra):
            st.markdown('<div class="bm-h2">Peripherals, displays and accessories</div>'
                        '<div class="bm-sub">Open Products and pick one of these categories.</div>', unsafe_allow_html=True)
            cols = st.columns(4)
            for i, (cat, n) in enumerate(extra.head(12).items()):
                cols[i % 4].button(f"{cat} ({n})", key=f"extra_{i}", on_click=go, args=("Products",), kwargs={"f_cat": [cat], "f_group": "Additional products"})


# ---------------------------------------------------------------- main
def main():
    st.session_state.setdefault("compare", [])
    st.session_state.setdefault("build", {})
    st.markdown(CSS, unsafe_allow_html=True)
    df = load_data(DATA_FILE.stat().st_mtime if DATA_FILE.exists() else 0.0)
    render_nav(df)
    page = st.session_state.nav
    with st.spinner("Loading…"):
        if page == "Home":
            page_home(df)
        elif page == "Products":
            page_products(df)
        elif page == "PC Builder":
            page_builder(df)
        elif page == "Price Comparison":
            page_compare(df)
        else:
            page_about(df)
    st.markdown('<div class="bm-foot">BuildMate is a university project prototype. Prices are collected from public retailer '
                'pages and may have changed. Check the store before you buy.</div>', unsafe_allow_html=True)


main()
