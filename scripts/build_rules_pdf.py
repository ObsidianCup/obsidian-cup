#!/usr/bin/env python3
"""Builds the rules PDF players download, in English and Bangla.

    python3 scripts/build_rules_pdf.py            build again if the rules changed
    python3 scripts/build_rules_pdf.py --force    build again anyway (after a design change)
    python3 scripts/build_rules_pdf.py --check    only says whether the PDFs are up to date

The words come from pages/rules.html and docs/translation/bn-received.json, never from
here, so the PDF and the Rules page always say the same. After a push that changes the
rules, .github/workflows/rules-pdf.yml runs this by itself.

Fixed addresses (linked from other pages and emails, do not rename):
    /assets/rules/obsidian-cup-rules.pdf       English
    /assets/rules/obsidian-cup-rules-bn.pdf    Bangla

Needs Google Chrome or Chromium 131 or newer (CHROME=<path> to choose one).
"""
import datetime, hashlib, html, json, os, re, shutil, subprocess, sys, tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/rules"
STATE = OUT / "version.json"          # which rules the PDFs were made from, and since when
FILES = {"en": "obsidian-cup-rules.pdf", "bn": "obsidian-cup-rules-bn.pdf"}
SITE = json.loads((ROOT / "site.json").read_text())["url"]
RULES_URL = f"{SITE}/pages/rules.html"
WORDS = {
    "en": {"contents": "In this document", "date": "Rules as of {}", "newest": "The newest version is always on the website:",
           "months": "January February March April May June July August September October November December".split()},
    "bn": {"contents": "যা যা আছে", "date": "{} পর্যন্ত হালনাগাদ", "newest": "সবচেয়ে নতুন নিয়ম সব সময় ওয়েবসাইটে:",
           "months": "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর".split()},
}


class RulesPage(HTMLParser):
    """Reads the heading, the lead and the numbered rules, in page order."""

    def __init__(self):
        super().__init__()
        self.head, self.rules, self.key, self.tag, self.text, self.rule = {}, [], None, None, "", False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "li" and re.fullmatch(r"rule-\d+", a.get("id") or ""):
            self.rules.append([])
            self.rule = True
        if tag in ("h1", "h2", "p", "li") and a.get("data-key"):
            self.key, self.tag, self.text = a["data-key"], tag, ""

    def handle_data(self, data):
        if self.key:
            self.text += data

    def handle_endtag(self, tag):
        if tag == "ol":
            self.rule = False
        if self.key and tag == self.tag:
            item = (self.tag, self.key, re.sub(r"\s+", " ", self.text).strip())
            if self.rule:
                self.rules[-1].append(item)
            elif self.tag in ("h1", "p"):
                self.head[self.key] = item
            self.key = None


def read_rules():
    page = RulesPage()
    page.feed((ROOT / "pages/rules.html").read_text(encoding="utf-8"))
    title = next(i for i in page.head.values() if i[0] == "h1")
    lead = next(i for i in page.head.values() if i[1] == "rules4-24")
    ids = len(re.findall(r'<li id="rule-\d+"', (ROOT / "pages/rules.html").read_text(encoding="utf-8")))
    if not page.rules or len(page.rules) != ids or any(not r or r[0][0] != "h2" or len(r) < 2 for r in page.rules):
        raise SystemExit("pages/rules.html is not built the way this script expects: every rule needs a heading and text.")
    bn = json.loads((ROOT / "docs/translation/bn-received.json").read_text(encoding="utf-8"))
    every = [title, lead] + [i for r in page.rules for i in r]
    missing = [k for _, k, _ in every if not bn.get(k, "").strip()]
    if missing:
        raise SystemExit("No Bangla yet for: " + ", ".join(missing))
    say = {"en": lambda i: i[2], "bn": lambda i: bn[i[1]].strip()}
    return {lang: {"title": f(title), "lead": f(lead), "rules": [[(t, f((t, k, x))) for t, k, x in r] for r in page.rules]}
            for lang, f in say.items()}


def nice(text):
    """The words before an early colon are the name of the rule: make them bold."""
    m = re.match(r"([^.:।]{2,55}):\s", text)
    return f"<b>{words(m[1])}:</b> {words(text[m.end():])}" if m else words(text)


def words(text):
    """Scores such as 25–0 stay on one line."""
    return re.sub(r"[0-9০-৯]+–[0-9০-৯]+", r'<span class="s">\g<0></span>', html.escape(text))


def digits(text, lang):
    return text.translate(str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")) if lang == "bn" else text


def document(lang, rules, day):
    w, asset = WORDS[lang], (ROOT / "assets").as_uri()
    date = digits(w["date"].format(f"{day.day} {w['months'][day.month - 1]} {day.year}"), lang)
    logo = (ROOT / "assets/logo-oc.svg").read_text(encoding="utf-8").replace("#f5f0e8", "#0b1012")
    contents = "".join(f'<li><a href="#r{n}">{html.escape(r[0][1])}</a></li>' for n, r in enumerate(rules["rules"], 1))
    body = ""
    for n, r in enumerate(rules["rules"], 1):
        inner, points = "", ""
        for tag, text in r[1:]:
            if tag == "li":
                points += f"<li>{nice(text)}</li>"
            else:
                inner += f"<p>{words(text)}</p>"
        inner += f"<ul>{points}</ul>" if points else ""
        body += f'<section id="r{n}"><h2><span class="n">{digits(str(n), lang)}</span>{html.escape(r[0][1])}</h2>{inner}</section>'
    faces = "".join(
        f"@font-face{{font-family:{fam};font-weight:{weight};src:url({asset}/fonts/{file}.woff2);{rng}}}"
        for fam, weight, file, rng in [
            ("U", 600, "unbounded-latin-600-normal", ""), ("F", 400, "figtree-latin-400-normal", ""), ("F", 500, "figtree-latin-500-normal", ""),
            ("B", 400, "noto-sans-bengali-bengali-400-normal", "unicode-range:U+0964-0965,U+0980-09FE,U+200C-200D,U+20B9,U+25CC"),
            ("B", 500, "noto-sans-bengali-bengali-500-normal", "unicode-range:U+0964-0965,U+0980-09FE,U+200C-200D,U+20B9,U+25CC")])
    count = "counter(page, bengali) ' / ' counter(pages, bengali)" if lang == "bn" else "counter(page) ' / ' counter(pages)"
    body_font, head_font = ("B,F", "B,F") if lang == "bn" else ("F", "U")
    # A5: big enough to read on a phone without zooming, prints larger on A4 or two pages to a sheet.
    return f"""<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><title>Obsidian Cup: {html.escape(rules['title'])}</title><style>
{faces}
@page{{size:A5;margin:13mm 13mm 15mm;@bottom-left{{content:"Obsidian Cup";font:500 8pt F;color:#4b565a}}@bottom-right{{content:{count};font:500 8pt {body_font};color:#4b565a}}}}
*{{box-sizing:border-box;margin:0}}
body{{font:400 {'10.6pt/1.55' if lang == 'bn' else '11pt/1.48'} {body_font},sans-serif;color:#14191b;background:#fff}}
b,.n,.date{{font-weight:500}} .s{{white-space:nowrap}} a{{color:inherit}}
header{{border-bottom:1.5pt solid #0b1012;padding-bottom:6mm}}
.brand{{display:flex;align-items:center;gap:3mm;font:600 11pt U}} .brand svg{{width:12mm;height:auto}}
h1{{font:{'500 25pt/1.35' if lang == 'bn' else '600 23pt/1.15'} {head_font};margin:9mm 0 4mm;letter-spacing:{'0' if lang == 'bn' else '-.02em'}}}
.date{{margin-top:4mm}} .small{{color:#4b565a;font-size:9.5pt}}
nav{{padding-top:6mm}} nav h2{{margin:0 0 3mm}}
nav ol{{columns:2;column-gap:8mm;padding-left:6mm;{'list-style:bengali;' if lang == 'bn' else ''}}} nav li{{padding:.8mm 0;break-inside:avoid}} nav a{{text-decoration-color:#9db4ba;text-underline-offset:2pt}}
.rules{{break-before:page}}
section{{padding-bottom:6mm}}
h2{{font:{'500 14.5pt/1.4' if lang == 'bn' else '600 12.5pt/1.3'} {head_font};margin-bottom:2.5mm;break-after:avoid;display:flex;gap:3mm;align-items:baseline}}
.n{{color:#3f6b77;min-width:6mm}}
p,li{{orphans:2;widows:2}} p+ul{{margin-top:2.5mm}}
ul{{padding-left:5mm}} li{{margin-bottom:2mm}} ul li::marker{{color:#3f6b77}} ul li{{break-inside:avoid}} ul li:last-child{{margin-bottom:0}}
</style></head><body>
<header><div class="brand">{logo}<span>Obsidian Cup</span></div><h1>{html.escape(rules['title'])}</h1><p>{html.escape(rules['lead'])}</p>
<p class="date">{date}</p><p class="small">{w['newest']} <a href="{RULES_URL}">{RULES_URL.split('//')[1]}</a></p></header>
<nav><h2>{w['contents']}</h2><ol>{contents}</ol></nav>
<div class="rules">{body}</div></body></html>"""


def chrome():
    for c in (os.environ.get("CHROME"), "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        if c and shutil.which(c):
            return shutil.which(c)
    raise SystemExit("Google Chrome or Chromium is needed. Set CHROME to where it is.")


def main():
    rules = read_rules()
    stamp = hashlib.sha256(json.dumps([rules, RULES_URL], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    old = json.loads(STATE.read_text()) if STATE.exists() else {}
    same = old.get("rules") == stamp and all((OUT / f).exists() for f in FILES.values())
    if "--check" in sys.argv:
        print("The rules PDFs are up to date." if same else "The rules changed: run python3 scripts/build_rules_pdf.py")
        raise SystemExit(0 if same else 1)
    if same and "--force" not in sys.argv:
        print("The rules have not changed, nothing to build.")
        return
    dhaka = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=6))).date()
    day = datetime.date.fromisoformat(old["date"]) if old.get("rules") == stamp else dhaka
    browser = chrome()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for lang, name in FILES.items():
            page, pdf = Path(tmp) / f"{lang}.html", Path(tmp) / name
            page.write_text(document(lang, rules[lang], day), encoding="utf-8")
            root = ["--no-sandbox"] if hasattr(os, "geteuid") and os.geteuid() == 0 else []
            subprocess.run([browser, "--headless=new", *root, "--disable-gpu", f"--user-data-dir={tmp}/profile", "--allow-file-access-from-files",
                            "--no-pdf-header-footer", "--generate-pdf-document-outline", "--virtual-time-budget=5000",
                            f"--print-to-pdf={pdf}", page.as_uri()], check=True, timeout=120, stderr=subprocess.DEVNULL)
            if not pdf.exists() or pdf.stat().st_size < 20000:
                raise SystemExit(f"{name} did not come out right, the old one is kept.")
        for name in FILES.values():
            shutil.copyfile(Path(tmp) / name, OUT / name)
    STATE.write_text(json.dumps({"date": day.isoformat(), "rules": stamp}, indent=1) + "\n")
    print(f"Built {', '.join(FILES.values())} (rules as of {day}).")


if __name__ == "__main__":
    main()
