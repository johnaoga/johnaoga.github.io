#!/usr/bin/env python3
"""Rebuild the generated parts of pub.html and tools.html.

    python scripts/build_pages.py           # rewrite pub.html and tools.html
    python scripts/build_pages.py --check   # only report problems, change nothing

pub.html   the publications table comes from john.bib
tools.html the tool cards come from tools.toml

Only the text between <!-- BEGIN AUTO-GENERATED: name --> and
<!-- END AUTO-GENERATED: name --> is replaced; the rest of each page is edited
by hand. The fields each file accepts are described at the top of john.bib and
tools.toml. Python 3.11+ standard library only.
"""
import argparse
import html
import os
import re
import sys
import tomllib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_LINKS = 2


class Problem(Exception):
    pass


# --------------------------------------------------------------------------- bib

def parse_bib(text):
    """Return [(type, key, {field: raw value})] for every entry of a .bib file."""
    entries, i, n = [], 0, len(text)
    while True:
        at = text.find("@", i)
        if at < 0:
            return entries
        m = re.compile(r"@\s*(\w+)\s*([{(])").match(text, at)
        if not m:
            i = at + 1
            continue
        kind, close = m.group(1).lower(), "}" if m.group(2) == "{" else ")"
        body_start = m.end()
        depth, j = 1, body_start
        while j < n and depth:  # find the closing brace of the entry
            if text[j] == "{":
                depth += 1
            elif text[j] == "}":
                depth -= 1
            j += 1
        if depth:
            raise Problem(f"unbalanced braces in the entry starting at line {text.count(chr(10), 0, at) + 1}")
        i = j
        if kind in ("comment", "string", "preamble"):
            continue
        body = text[body_start:j - 1]
        key, _, rest = body.partition(",")
        entries.append((kind, key.strip(), parse_fields(rest, key.strip())))


def parse_fields(s, key):
    fields, i, n = {}, 0, len(s)
    while i < n:
        m = re.compile(r"\s*,?\s*([\w-]+)\s*=\s*").match(s, i)
        if not m:
            if s[i:].strip(" \t\r\n,"):
                raise Problem(f"{key}: cannot read fields near {s[i:i + 40]!r}")
            break
        name, i = m.group(1).lower(), m.end()
        if i < n and s[i] == "{":
            depth, j = 1, i + 1
            while j < n and depth:
                depth += {"{": 1, "}": -1}.get(s[j], 0)
                j += 1
            value, i = s[i + 1:j - 1], j
        elif i < n and s[i] == '"':
            j = s.index('"', i + 1)
            value, i = s[i + 1:j], j + 1
        else:
            m2 = re.compile(r"[^,\s]+").match(s, i)
            value, i = m2.group(0), m2.end()
        fields[name] = value
    return fields


ACCENTS = {"'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303", "c": "\u0327", "=": "\u0304"}


def latex_to_text(s):
    s = re.sub(r"\s+", " ", s).strip()
    # \'e, \'{e}, {\'e}, {\'{e}}, \c{c} -> letter + combining mark
    s = re.sub(r"\\([`'^\"~=c])\s*\{?\s*([A-Za-z])\s*\}?",
               lambda m: m.group(2) + ACCENTS[m.group(1)], s)
    s = s.replace("\\&", "&").replace("\\_", "_").replace("\\%", "%").replace("--", "–").replace("~", " ")
    s = s.replace("{", "").replace("}", "")
    import unicodedata
    return unicodedata.normalize("NFC", s)


def clean_url(s):
    """URLs keep ~ and %; only BibTeX escapes and braces go."""
    return re.sub(r"\s+", "", s).replace("\\_", "_").replace("\\%", "%").replace("\\&", "&").replace("{", "").replace("}", "")


def person(name):
    name = latex_to_text(name)
    if "," in name:
        return name
    parts = name.split()
    k = len(parts) - 1
    while k > 0 and parts[k - 1][:1].islower():  # von, de, van ...
        k -= 1
    return f"{' '.join(parts[k:])}, {' '.join(parts[:k])}" if k else name


ICONS = {"pdf": "fa-file-pdf", "slides": "fa-file-powerpoint", "video": "fa-file-video",
         "results": "fa-chart-bar", "code": "fa-file-code", "preprint": "fa-file-alt", "link": "fa-link"}
TITLES = {"pdf": "Paper", "slides": "Slides", "video": "Video",
          "results": "Supplementary material: experimental results"}


def link_kind(label):
    low = label.lower()
    if any(w in low for w in ("code", "github", "gitlab", "software")):
        return "code"
    if any(w in low for w in ("arxiv", "preprint", "hal", "report")):
        return "preprint"
    return "link"


def icon(kind, url, title=None):
    tag = "strong" if kind == "pdf" else "span"
    cls = "style1" if kind == "pdf" else "style3"
    return (f'<a href="{html.escape(url)}" class="{cls}" target="_blank" title="{html.escape(title or TITLES[kind])}">'
            f'<{tag} class="icon solid {ICONS[kind]}"></{tag}></a>')


def parse_links(value, key):
    out = []
    for item in [x.strip() for x in re.sub(r"\s+", " ", value).split(",") if x.strip()]:
        label, _, url = item.rpartition(" ")
        label, url = latex_to_text(label), clean_url(url)
        if not label or "://" not in url and not url.startswith(("./", "/")):
            raise Problem(f"{key}: each item of links must be 'Label URL', got {item!r}")
        out.append((label, url))
    if len(out) > MAX_LINKS:
        raise Problem(f"{key}: at most {MAX_LINKS} links, got {len(out)}")
    return out


def publication_rows(bib_path):
    with open(bib_path, encoding="utf-8") as f:
        entries = parse_bib(f.read())
    pubs, problems = [], []
    for kind, key, fl in entries:
        try:
            for need in ("author", "title"):
                if need not in fl:
                    raise Problem(f"{key}: missing field {need}")
            status = latex_to_text(fl.get("status", ""))
            if not status and "year" not in fl:
                raise Problem(f"{key}: missing field year (or set status)")
            venue = latex_to_text(fl.get("venue") or fl.get("journal") or fl.get("booktitle") or "")
            typ = {"article": "journal", "inproceedings": "conference"}.get(kind, "other")
            label = {"journal": "journal paper", "conference": "conference paper"}.get(typ, kind)
            extra = [latex_to_text(x) for x in (fl.get("note", ""), status) if x]
            authors = "; ".join(person(a) for a in re.split(r"\s+and\s+", fl["author"]))
            title = latex_to_text(fl["title"]).rstrip(".")
            icons = []
            pdf = fl.get("pdf") or fl.get("url")
            if pdf:
                icons.append(icon("pdf", clean_url(pdf)))
            for field in ("slides", "video", "results"):
                if fl.get(field):
                    icons.append(icon(field, clean_url(fl[field])))
            for lab, url in parse_links(fl.get("links", ""), key):
                icons.append(icon(link_kind(lab), url, lab))
            ref = f"{html.escape(authors)}:<br /> <b>{html.escape(title)}</b>."
            if venue:
                ref += f" <i>{html.escape(venue)}</i>"
            ref += f" <em>({html.escape(', '.join([label] + extra))})</em>"
            row = (f'<tr class="rowpub {typ}pub{" ongoingpub" if status else ""}">\n'
                   f"\t<td></td>\n\t<td>{ref}</td>\n\t<td class=\"pub\">{' '.join(icons)}</td>\n</tr>")
            group = "Under review &amp; in progress" if status else latex_to_text(fl["year"])
            pubs.append((group, row))
        except Problem as e:
            problems.append(str(e))
    # ongoing work first, then by year (newest first); john.bib order within a group
    order = sorted(range(len(pubs)), key=lambda i: (not pubs[i][0].startswith("Under"),
                                                     -int(pubs[i][0]) if pubs[i][0].isdigit() else 0, i))
    out, last = [], None
    for i in order:
        group, row = pubs[i]
        if group != last:
            out.append(f'<tr class="yearrow">\n\t<td colspan="3">{group}</td>\n</tr>')
            last = group
        out.append(row)
    return out, problems, len(pubs)


# ------------------------------------------------------------------------- tools

def tool_sections(toml_path):
    with open(toml_path, "rb") as f:
        data = tomllib.load(f)
    sections, problems = data.get("sections", {}), []
    cards = {sid: [] for sid in sections}
    for t in data.get("tool", []):
        name = t.get("name", "?")
        try:
            for need in ("name", "section", "description"):
                if need not in t:
                    raise Problem(f"tool {name}: missing {need}")
            if t["section"] not in sections:
                raise Problem(f"tool {name}: unknown section {t['section']!r} (known: {', '.join(sections)})")
            links = t.get("links", {})
            if len(links) > MAX_LINKS:
                raise Problem(f"tool {name}: at most {MAX_LINKS} links, got {len(links)}")
            head = (f'<img src="{html.escape(t["image"])}" alt="{html.escape(t["name"])}" />' if t.get("image") else "")
            meta = " &bull; ".join(html.escape(x) for x in [t.get("years", "")] + list(t.get("tags", [])) if x)
            card = ['<div class="card">', f'\t<header>{head}<h4>{html.escape(t["name"])}</h4></header>']
            if meta:
                card.append(f'\t<div class="meta">{meta}</div>')
            card.append(f'\t<p>{t["description"].strip()}</p>')  # description may hold HTML
            if links:
                card.append('\t<ul class="actions">')
                card += [f'\t\t<li><a href="{html.escape(u)}" class="button small" target="_blank">{html.escape(l)}</a></li>'
                         for l, u in links.items()]
                card.append("\t</ul>")
            card.append("</div>")
            cards[t["section"]].append("\n".join(card))
        except Problem as e:
            problems.append(str(e))
    out, count = [], 0
    for sid, sec in sections.items():
        if not cards[sid]:
            continue
        count += len(cards[sid])
        intro = f'\n\t\t<p>{sec["intro"]}</p>' if sec.get("intro") else ""
        body = "\n".join(indent(c, 2) for c in cards[sid])
        out.append(f'<section class="main" id="{html.escape(sid)}">\n'
                   f'\t<header class="major">\n\t\t<h2>{html.escape(sec.get("title", sid))}</h2>{intro}\n\t</header>\n'
                   f'\t<div class="cards">\n{body}\n\t</div>\n</section>')
    return out, problems, count


# ------------------------------------------------------------------------ output

def indent(block, tabs):
    return "\n".join(("\t" * tabs + line) if line else line for line in block.split("\n"))


def splice(page, name, blocks, check):
    path = os.path.join(ROOT, page)
    with open(path, encoding="utf-8") as f:
        text = f.read()
    m = re.search(rf"([ \t]*)<!-- BEGIN AUTO-GENERATED: {name} .*?-->\n(.*?)([ \t]*)<!-- END AUTO-GENERATED: {name} -->",
                  text, re.S)
    if not m:
        raise Problem(f"{page}: markers <!-- BEGIN/END AUTO-GENERATED: {name} --> not found")
    tabs = len(m.group(1).expandtabs(4)) // 4
    new_body = "\n\n".join(indent(b, tabs) for b in blocks) + "\n"
    if new_body == m.group(2):
        return False
    if not check:
        with open(path, "w", encoding="utf-8") as f:
            f.write(text[:m.start(2)] + new_body + text[m.end(2):])
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="report problems, change nothing")
    args = ap.parse_args()

    failed = False
    jobs = [("pub.html", "publications", "john.bib", publication_rows, "publications"),
            ("tools.html", "tools", "tools.toml", tool_sections, "tools")]
    for page, name, source, build, what in jobs:
        try:
            blocks, problems, count = build(os.path.join(ROOT, source))
            if problems:
                failed = True
                print(f"{source}: " + "\n  ".join(["problems:"] + problems))
                continue
            changed = splice(page, name, blocks, args.check)
            state = ("would change" if args.check else "updated") if changed else "unchanged"
            print(f"{page:11s} {count:3d} {what} from {source}: {state}")
        except (Problem, OSError, tomllib.TOMLDecodeError) as e:
            failed = True
            print(f"{source}: {e}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
