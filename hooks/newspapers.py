"""Keeps the Newspapers section sorted newest first.

Each newspaper is a page in docs/newspapers/ with front matter:
    title: 1st Edition
    paper_date: 2026-05-06      (the date used for sorting)
    label: May 6, 2026          (optional text shown next to the title)
Nothing here needs editing when a newspaper is added. The sidebar and the list on
the Newspapers page are rebuilt on every build.
"""
import html
import os
import re

SECTION = "newspapers"
MARKER = "<!-- newspaper-list -->"


def _front(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    m = re.match(r"^---\n(.*?)\n---", text, re.S)
    data = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                data[k.strip()] = v.strip()
    return data


def _papers(docs_dir):
    folder = os.path.join(docs_dir, SECTION)
    papers = []
    if not os.path.isdir(folder):
        return papers
    for name in os.listdir(folder):
        if not name.endswith(".md") or name == "index.md":
            continue
        fm = _front(os.path.join(folder, name))
        papers.append({
            "file": f"{SECTION}/{name}",
            "title": fm.get("title", name[:-3]),
            "date": fm.get("paper_date", ""),
            "label": fm.get("label", ""),
        })
    papers.sort(key=lambda p: p["date"], reverse=True)   # ISO dates sort correctly; newest first
    return papers


def on_config(config):
    papers = _papers(config["docs_dir"])
    entries = [{p["title"]: p["file"]} for p in papers]
    nav = config.get("nav") or []
    for i, item in enumerate(nav):
        if isinstance(item, dict) and "Newspapers" in item:
            nav[i] = {"Newspapers": [f"{SECTION}/index.md"] + entries}
    return config


def on_page_markdown(markdown, page, config, files):
    if MARKER not in markdown:
        return markdown
    papers = _papers(config["docs_dir"])
    if not papers:
        return markdown.replace(MARKER, "No newspapers yet.")
    rows = []
    for p in papers:
        link = os.path.basename(p["file"])
        label = f" ({html.escape(p['label'])})" if p["label"] else ""
        rows.append(f"- [{html.escape(p['title'])}]({link}){label}")
    return markdown.replace(MARKER, "\n".join(rows))
