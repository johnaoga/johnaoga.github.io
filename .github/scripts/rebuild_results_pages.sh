#!/usr/bin/env bash
# Check and rebuild every paper results page of the site.
#
# A results page is any top-level folder holding both build_site.py and data/
# (e.g. patternvar/). For each one, `build_site.py data --check` validates the
# CSVs, then `build_site.py data` rewrites data/ in place (meta.json gets a new
# date only if a file changed). To add a page, copy its folder to the repo
# root: nothing here needs editing.
#
# Run it locally from the repo root:  bash .github/scripts/rebuild_results_pages.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

found=0
failed=()
for script in */build_site.py; do
  [ -e "$script" ] || continue
  page=$(dirname "$script")
  [ -d "$page/data" ] || { echo "skip $page/ (no data/ folder)"; continue; }
  found=$((found + 1))
  echo "::group::$page/"
  if (cd "$page" && python3 build_site.py data --check && python3 build_site.py data); then
    echo "::endgroup::"
    echo "ok   $page/"
  else
    echo "::endgroup::"
    echo "::error::$page/: data/ check failed (see the log above)"
    failed+=("$page")
  fi
done

echo "$found results page(s) found"
if [ ${#failed[@]} -gt 0 ]; then
  echo "failed: ${failed[*]}"
  exit 1
fi
