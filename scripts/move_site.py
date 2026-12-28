#!/usr/bin/env python3
"""Changes the website's address everywhere, for moving to a new host or domain.

    python3 scripts/move_site.py https://NEW --prepare        before the move: code login accepts the new address too
    python3 scripts/move_site.py https://NEW --dry-run        only shows what the move would change
    python3 scripts/move_site.py https://NEW                  the move itself
    python3 scripts/move_site.py --redirect-old               weeks later: the old Vercel address sends people to the new one
    python3 scripts/move_site.py --check                      is the address written anywhere this script would miss?

The current address and the earlier ones are kept in site.json. Published legal
texts, old notes and database files that were already run are left alone.
The check also runs on every push (.github/workflows/address-check.yml).
The whole move, step by step: docs/MOVING-HOSTS.md.
"""
import json, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site.json"
EDGE = "supabase/functions/login-with-code/index.ts"
# Never changed: agreed legal texts, history, and migrations that were already run.
KEEP = ("legal/", "docs/legal/", "docs/HISTORY.md", "docs/HANDOVER.md", "docs/WEBSITE-AUDIT-2026-11.md",
        "docs/REGISTRATION-WHAT-IF-AUDIT.md", "docs/MOVING-HOSTS.md", "scripts/move_site.py",
        "supabase/seed/", "supabase/migrations/", "wrangler.jsonc")
# May name an old address on purpose.
OLD_OK = KEEP + ("site.json", "vercel.json", EDGE)
HOST_FILES = {"_headers", "_redirects", ".htaccess"}      # made by build_host_files.py


def files():
    """Every text file in the repo, as (path from the top, text)."""
    names = subprocess.run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                           cwd=ROOT, check=True, capture_output=True).stdout.decode().split("\0")
    for rel in sorted(set(filter(None, names))):
        path = ROOT / rel
        if not path.is_file():
            continue
        try:
            yield rel, path.read_bytes().decode("utf-8")
        except UnicodeDecodeError:
            pass                                          # a picture, font or PDF


def host(url):
    return url.split("//")[1]


def allow_in_login(new):
    """The code login accepts the new address as well as the ones it already knows."""
    path = ROOT / EDGE
    text = path.read_text(encoding="utf-8")
    if f"'{new}'" in text:
        return False
    out, n = re.subn(r"(const ALLOWED = \[)", lambda m: f"{m[1]}'{new}', ", text, count=1)
    if n != 1:
        raise SystemExit(f"Could not find the ALLOWED list in {EDGE}; add {new} there by hand")
    path.write_text(out, encoding="utf-8")
    return True


def check(site):
    now, old = host(site["url"]), [host(u) for u in site.get("old", [])]
    wrong = []
    for rel, text in files():
        if rel.startswith(KEEP) or rel in HOST_FILES:
            continue
        if rel.startswith("js/") and now in text:
            wrong.append(f"{rel}: the address is written in a page script; use location.origin")
        for h in old:
            if h in text and rel not in OLD_OK:
                wrong.append(f"{rel}: still has the old address {h}")
        # Any other hosting address of ours (a preview, the Cloudflare copy) must not slip in.
        for h in set(re.findall(r"obsidian-?cup[a-z0-9.-]*\.(?:vercel\.app|workers\.dev|pages\.dev|netlify\.app)", text)):
            if h != now and h not in old:
                wrong.append(f"{rel}: has the hosting address {h}")
    if site["url"] not in (ROOT / EDGE).read_text(encoding="utf-8"):
        wrong.append(f"{EDGE}: does not accept {site['url']}")
    if wrong:
        raise SystemExit("The site could not move cleanly:\n  " + "\n  ".join(wrong))
    print(f"Ready to move: {site['url']} is written only where move_site.py changes it")


def redirect_old(site):
    olds = [host(u) for u in site.get("old", []) if host(u).endswith(".vercel.app")]
    if not olds:
        raise SystemExit("There is no old Vercel address yet; this step comes after the move")
    path = ROOT / "vercel.json"
    cfg = json.loads(path.read_text(encoding="utf-8"))
    rules = [r for r in cfg.get("redirects", []) if "has" not in r]
    cfg["redirects"] = [{"source": "/:path*", "has": [{"type": "host", "value": h}],
                         "destination": site["url"] + "/:path*", "permanent": True} for h in olds] + rules
    path.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{', '.join(olds)} will send every page to {site['url']} after the next push")


def move(site, new, dry):
    old = site["url"]
    if new == old:
        raise SystemExit(f"The site is already set to {old}")
    changed = []
    for rel, text in files():
        if rel.startswith(KEEP) or rel in HOST_FILES or rel in (EDGE, "site.json", "vercel.json"):
            continue
        # not inside a longer address, such as my-obsidiancup.com or obsidiancup.com.bd
        out = re.sub(rf"(?<![A-Za-z0-9.-]){re.escape(host(old))}(?![A-Za-z0-9-]|\.[A-Za-z0-9])", host(new), text)
        if out != text:
            changed.append(rel)
            if not dry:
                (ROOT / rel).write_bytes(out.encode("utf-8"))
    if not dry:
        allow_in_login(new)
        site["old"] = [u for u in site.get("old", []) if u != new] + [old]
        site["url"] = new
        SITE.write_text(json.dumps(site) + "\n", encoding="utf-8")
        # A move back must not leave the "old address" redirect pointing away from it.
        cfg = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        if any("has" in r for r in cfg.get("redirects", [])):
            cfg["redirects"] = [r for r in cfg["redirects"] if "has" not in r]
            (ROOT / "vercel.json").write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_host_files.py")], check=True)
    for rel in changed:
        print("would change" if dry else "changed", rel)
    print(f"\n{len(changed)} files {'would change' if dry else 'changed'}: {old} -> {new}")
    if not dry:
        check(site)
        print("Next: docs/MOVING-HOSTS.md, step 5.")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    if len(flags) > 1 or flags - {"--prepare", "--dry-run", "--redirect-old", "--check"}:
        raise SystemExit(__doc__)
    site = json.loads(SITE.read_text(encoding="utf-8"))
    if flags & {"--check", "--redirect-old"}:
        if args:
            raise SystemExit(__doc__)
        return check(site) if "--check" in flags else redirect_old(site)
    if len(args) != 1 or not re.fullmatch(r"https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}", args[0]):
        raise SystemExit("Give the new address like this, with nothing after it: "
                         "python3 scripts/move_site.py https://example.com")
    if "--prepare" in flags:
        print("Code login accepts", args[0], "too" if allow_in_login(args[0]) else "already",
              f"\nNow deploy {EDGE} in Supabase (docs/MOVING-HOSTS.md, step 3).")
        return
    move(site, args[0], "--dry-run" in flags)


if __name__ == "__main__":
    main()
