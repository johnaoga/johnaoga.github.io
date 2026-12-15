#!/usr/bin/env python3
"""Rebuild the static results page from a results folder.

The page (index.html, css/, js/) draws every chart in the browser from the
CSV files in data/. This script refreshes data/ from a results folder and can
package the site as a zip, ready for GitHub Pages or any static host.

    python build_site.py RESULTS_DIR                 # refresh data/ in place
    python build_site.py RESULTS_DIR --zip site.zip  # ...and package the site
    python build_site.py RESULTS_DIR --check         # only report what is missing
    python build_site.py --serve                     # preview at http://localhost:8000

RESULTS_DIR holds the summary CSVs written by the analysis (blocks.csv,
pairs.csv, ...). A file name may carry a prefix, e.g. 1234-blocks.csv. Rows
whose `group` column is not the chosen group (default: final) are dropped.
Only the Python standard library is used.
"""
import argparse
import csv
import datetime as dt
import glob
import hashlib
import http.server
import io
import json
import os
import socketserver
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

# file -> (needed, columns the charts read). Keep in sync with js/static-dash.js.
FILES = {
    "blocks.csv": ["block", "block_desc", "task", "arm", "approach", "ref", "ref_rank", "n", "solved", "ratio_gm",
                   "ratio_ci_lo", "ratio_ci_hi", "wilcoxon_p", "common_with_ref", "faster_than_ref",
                   "time_median_s", "us_per_node_median"],
    "compare_p13.csv": ["block", "arm", "ref", "ratio_old"],
    "ratio_to_best.csv": ["block", "arm", "approach", "ratio_to_best"],
    "cactus.csv": ["block", "arm", "approach", "n_solved", "time_s"],
    "pairs.csv": ["block", "task", "arm", "approach", "ref", "ref_rank", "dataset", "minsup", "query", "solved",
                  "ref_solved", "time_s", "ref_time_s", "time_capped_s", "ref_time_capped_s", "ratio"],
    "instances.csv": ["task", "dataset", "minsup", "minsup_value", "query", "ablation", "arm", "approach",
                      "solved", "status", "time_s", "nodes", "n_solutions"],
    "status.csv": ["block", "arm", "approach", "status", "n"],
    "model_size.csv": ["task", "arm", "approach", "n_instances", "sum_scope_median", "int_vars_median",
                       "constraints_median", "struct_vars_median"],
    "ablation_summary.csv": ["block", "task", "arm", "approach", "variant", "n", "both_solved", "ratio_gm",
                             "ratio_ci_lo", "ratio_ci_hi", "wilcoxon_p", "ratio_min", "ratio_max",
                             "nodes_ratio_gm", "same_tree", "same_answer"],
    "ablation.csv": ["block", "arm", "variant", "dataset", "minsup", "query", "time_s", "default_time_s",
                     "solved", "default_solved", "nodes_ratio"],
    "counters_ab2.csv": ["block", "arm", "variant", "n", "idle_frac_median", "propagator_calls_per_node",
                         "propagator_idle_per_node", "propagator_skips_per_node", "support_counts_per_node"],
    "concept_incumbents.csv": ["instance", "pv", "std", "orig-omegaps-mip"],
    "parity.csv": ["task", "dataset", "minsup", "query", "ablation", "verdict", "arms_done"],
    "provenance.csv": ["approach", "done", "runs"],
}
SITE_FILES = ["index.html", "css/theme.css", "css/style.css", "js/d3.v7.min.js", "js/static-dash.js",
              "js/charts.js", "js/LICENSE-d3.txt", ".nojekyll", "build_site.py", "README.md"]


def find(results, name):
    exact = os.path.join(results, name)
    if os.path.isfile(exact):
        return exact
    hits = [p for p in sorted(glob.glob(os.path.join(results, "*" + name)))
            if os.path.basename(p).split("-", 1)[-1] == name]
    return hits[0] if hits else None


def read_rows(path, group):
    with open(path, newline="", encoding="utf-8") as f:
        rd = csv.DictReader(f)
        cols = rd.fieldnames or []
        rows = [r for r in rd if "group" not in cols or group is None or r.get("group") == group]
    return cols, rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("results", nargs="?", help="folder with the summary CSVs")
    ap.add_argument("--group", default="final", help="keep rows of this run group (default: final; 'all' keeps every row)")
    ap.add_argument("--zip", metavar="OUT.zip", help="also package the site as a zip (folder patternvar/ inside)")
    ap.add_argument("--check", action="store_true", help="report missing files and columns, change nothing")
    ap.add_argument("--serve", action="store_true", help="serve this folder at http://localhost:8000 to preview")
    args = ap.parse_args()

    if args.serve:
        os.chdir(HERE)
        print("Serving the page at http://localhost:8000 (Ctrl+C to stop)")
        with socketserver.TCPServer(("", 8000), http.server.SimpleHTTPRequestHandler) as httpd:
            httpd.serve_forever()
        return
    if not args.results:
        ap.error("give the results folder (or --serve)")

    group = None if args.group == "all" else args.group
    problems, staged = [], {}
    for name, need in FILES.items():
        path = find(args.results, name)
        if not path:
            problems.append(f"missing {name}")
            continue
        cols, rows = read_rows(path, group)
        lacking = [c for c in need if c not in cols]
        if lacking:
            problems.append(f"{name}: missing column(s) {', '.join(lacking)}")
        if not rows:
            problems.append(f"{name}: no rows for group {group!r}")
        staged[name] = (path, cols, rows)
        print(f"{name:24s} {len(rows):6d} rows  <- {os.path.relpath(path)}")

    if problems:
        print("\nProblems:\n  " + "\n  ".join(problems))
    if args.check:
        sys.exit(1 if problems else 0)
    if any(p.startswith("missing ") for p in problems):
        sys.exit("Not all files were found; data/ was left unchanged.")

    in_place = os.path.realpath(args.results) == os.path.realpath(DATA)
    try:
        with open(os.path.join(DATA, "meta.json"), encoding="utf-8") as f:
            old_meta = json.load(f)
    except (OSError, ValueError):
        old_meta = {}

    os.makedirs(DATA, exist_ok=True)
    manifest = {}
    for name, (path, cols, rows) in staged.items():
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
        text = buf.getvalue()
        with open(os.path.join(DATA, name), "w", encoding="utf-8", newline="") as f:
            f.write(text)
        manifest[name] = {"rows": len(rows), "sha256": hashlib.sha256(text.encode()).hexdigest()[:16]}
    source = os.path.basename(os.path.normpath(args.results)) + (f" (group {group})" if group else "")
    if in_place and old_meta.get("source"):
        source = old_meta["source"]  # rebuilding data/ from itself: keep where it first came from
    if old_meta.get("files") == manifest and old_meta.get("source") == source:
        # nothing changed: keep the old date so CI makes no empty commit
        print(f"\ndata/ unchanged ({len(manifest)} files); meta.json kept")
    else:
        meta = {
            "built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
            "source": source,
            "files": manifest,
        }
        with open(os.path.join(DATA, "meta.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=1)
        print(f"\nWrote {len(manifest)} files to {os.path.relpath(DATA)}/")

    if args.zip:
        with zipfile.ZipFile(args.zip, "w", zipfile.ZIP_DEFLATED) as z:
            for rel in SITE_FILES + ["data/" + n for n in FILES] + ["data/meta.json"]:
                p = os.path.join(HERE, rel)
                if os.path.exists(p):
                    z.write(p, "patternvar/" + rel)
        print(f"Packaged the site in {args.zip}")


if __name__ == "__main__":
    main()
