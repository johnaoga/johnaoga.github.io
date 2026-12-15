# Pattern Variables: experimental results page

A static page with every result chart of the *Pattern Variables* paper
(CPAIOR 2027). It is meant for <https://johnaoga.github.io/patternvar>. All
charts are drawn in the browser from the CSV files in `data/`, so the page
needs no server code and no build step beyond copying the data.

```
index.html          the page
css/theme.css       colours, fonts and spacing (light and dark)
css/style.css       layout and chart styles
js/d3.v7.min.js     d3 v7.9 (ISC licence, see js/LICENSE-d3.txt)
js/static-dash.js   loads data/*.csv and re-draws charts on changes
js/charts.js        every chart
data/*.csv          the results; data/meta.json says when and from what
build_site.py       refreshes data/ from a results folder
```

## Publishing (johnaoga.github.io/patternvar)

This folder lives in the `johnaoga.github.io` repository and is served at
<https://johnaoga.github.io/patternvar/>. The workflow
`.github/workflows/results-pages.yml` runs on every push to `main` that
changes `*/data/**` or `*/build_site.py`. It runs
`build_site.py data --check` and then `build_site.py data` for **every**
top-level folder that holds `build_site.py` and `data/`, commits the refreshed
`data/meta.json` and asks GitHub Pages to republish. If a CSV lacks a column
the charts need, the run fails and the Actions tab shows which one.

To add the results page of another paper, copy a folder with the same layout
(`index.html`, `css/`, `js/`, `data/`, `build_site.py`, `.nojekyll`) to the
repository root and push. The workflow picks it up without any change. To run
the same check locally: `bash .github/scripts/rebuild_results_pages.sh`.

Results pages are not listed in the site menu. Link them from the paper's row
in `pub.html` with the supplementary-material icon (snippet at the top of the
publications table), or with `supp = {patternvar/}` in `john.bib` when using
`bibparser.py`.

`.nojekyll` stops GitHub from running Jekyll over the files. All paths are
relative.

## Rebuild with new results

```
python build_site.py RESULTS_DIR            # refresh data/
python build_site.py data                   # re-check data/ after editing it by hand
python build_site.py RESULTS_DIR --check    # only check files and columns
python build_site.py --serve                # preview at http://localhost:8000
python build_site.py RESULTS_DIR --zip patternvar.zip
```

`RESULTS_DIR` is the folder with the summary CSVs (`blocks.csv`, `pairs.csv`,
...); a prefix such as `1234-blocks.csv` is accepted. Only rows of the `final`
run group are kept (`--group all` keeps every row). The script needs Python 3.8+
and nothing else. Commit and push the changed `data/` to update the site.

Opening `index.html` straight from disk (`file://`) does not work, because
browsers block reading `data/` that way: use `--serve` to preview.

## Changing the page

Chart code is in `js/charts.js`: each `dash.draw('name', …)` fills the
element with `data-draw="name"` in `index.html`. Block and arm choices in the
paper figures (Tables 3 and 4, the summary) are the lists `P.T3`, `P.T4` and
`P.SUMMARY`, the same as `T3`, `T4` and `SUMMARY` in `paper_figures.py`.
