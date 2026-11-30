"""Build the past-seasons lists for the database from the site's own pages.

The "Have you played before?" step lets players pick their season, team and award
from these lists, so they must match what the site shows. This reads
pages/volleyball.html and pages/futsal.html and rewrites the block between
'-- history:begin' and '-- history:end' in the newest migration that has it.

Run after changing past seasons on the site:  python3 scripts/build_history_seed.py
Check only (exit 1 if out of date):            python3 scripts/build_history_seed.py --check
"""
import html, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# key, sport, number, name, starts, ends, venue, page, article id
SEASONS = [
    ("vb-s1", "volleyball", 1, "Obsidian Volleyball Cup", "2026-01-11", "2026-01-12", "DBox Sports Complex", "volleyball", "ovc-s1"),
    ("vb-s2", "volleyball", 2, "Obsidian Volleyball All Stars Cup", "2026-02-06", "2026-02-07", "Shaheed Noor Hossain National Volleyball Stadium", "volleyball", "ovasc-s1"),
    ("vb-s3", "volleyball", 3, "Obsidian Volleyball Super Cup", "2026-04-03", "2026-04-04", "Shaheed Noor Hossain National Volleyball Stadium", "volleyball", "ovsc-s2"),
    ("fs-s1", "futsal", 1, "Obsidian Futsal Cup", "2026-06-23", "2026-06-23", "JAFF Arena and Academy, Bashundhara", "futsal", None),
    ("vb-s4", "volleyball", 4, "Obsidian Volleyball Cup", "2026-07-01", "2026-07-04", "Shaheed Noor Hossain National Volleyball Stadium", "volleyball", "ovc-s4"),
]
AWARDS = {"br-award-mvp": "mvp", "br-award-spike": "spiker", "br-award-set": "setter", "br-award-dig": "receiver"}

def text(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()

def q(s):
    return "'" + s.replace("'", "''") + "'"

def article(page, aid):
    src = (ROOT / "pages" / f"{page}.html").read_text(encoding="utf-8")
    if aid is None:
        m = re.search(r'<article class="g-event".*?</article>', src, re.S)
    else:
        m = re.search(r'<article class="g-event" id="%s".*?</article>' % re.escape(aid), src, re.S)
    if not m:
        sys.exit(f"season {aid} not found on {page}.html")
    return m.group(0)

def parse(block):
    teams, awards = {}, []   # teams: (category, name) -> result
    for champ in block.split('<div class="g-champ">')[1:]:
        cat = text(re.search(r'g-champ-cat">(.*?)</span>', champ, re.S).group(1))
        teams[(cat, text(re.search(r'g-champ-name">(.*?)</span>', champ, re.S).group(1)))] = "champion"
        teams[(cat, text(re.search(r'g-champ-rname">(.*?)</span>', champ, re.S).group(1)))] = "runner_up"
    tl = re.search(r'<div class="g-awards g-teams">(.*?)</div></div></div>', block, re.S)
    if tl:
        for cat, names in re.findall(r'<h4>(.*?)</h4><p class="g-teamlist">(.*?)</p>', tl.group(1), re.S):
            for n in text(names).split(","):
                if n.strip():
                    teams.setdefault((text(cat), n.strip()), None)
    aw = re.search(r'<div class="g-awards">(.*?)</div></div></div>', block, re.S)
    if aw:
        for col in re.findall(r'<div class="g-award-col">(.*?)</dl>', aw.group(1), re.S):
            cat = text(re.search(r"<h4>(.*?)</h4>", col, re.S).group(1))
            for cls, who in re.findall(r'<div class="br-award (br-award-\w+)"><dt>.*?</dt><dd>(.*?)</dd></div>', col, re.S):
                awards.append((cat, AWARDS[cls], text(who)))
    return teams, awards

def build():
    out = ["-- history:begin (written by scripts/build_history_seed.py from the site's pages; do not edit by hand)"]
    for key, sport, num, name, s, e, venue, page, aid in SEASONS:
        out.append(f"insert into public.history_seasons (key, sport, number, name, starts_on, ends_on, venue) values "
                   f"({q(key)}, {q(sport)}, {num}, {q(name)}, {q(s)}, {q(e)}, {q(venue)}) on conflict (key) do update set "
                   f"sport = excluded.sport, number = excluded.number, name = excluded.name, starts_on = excluded.starts_on, "
                   f"ends_on = excluded.ends_on, venue = excluded.venue;")
        teams, awards = parse(article(page, aid))
        for (cat, team), res in sorted(teams.items()):
            r = q(res) if res else "null"
            out.append(f"insert into public.history_teams (season_key, category, name, result) values ({q(key)}, {q(cat)}, {q(team)}, {r}) "
                       f"on conflict (season_key, category, name) do update set result = excluded.result;")
        for cat, award, who in awards:
            out.append(f"insert into public.history_awards (season_key, category, award, winner_name) values ({q(key)}, {q(cat)}, {q(award)}, {q(who)}) "
                       f"on conflict (season_key, category, award) do update set winner_name = excluded.winner_name;")
    out.append("-- history:end")
    return "\n".join(out)

def main():
    target = None
    for f in sorted((ROOT / "supabase/migrations").glob("*.sql")):
        if "-- history:begin" in f.read_text(encoding="utf-8"):
            target = f
    if target is None:
        sys.exit("no migration has a '-- history:begin' block")
    src = target.read_text(encoding="utf-8")
    new = re.sub(r"-- history:begin.*?-- history:end", lambda m: build(), src, flags=re.S)
    if "--check" in sys.argv:
        if new != src:
            sys.exit(f"{target.name}: past-seasons list is out of date; run python3 scripts/build_history_seed.py")
        print("past-seasons list up to date")
        return
    target.write_text(new, encoding="utf-8")
    print(f"wrote past seasons into {target.name}")

if __name__ == "__main__":
    main()
