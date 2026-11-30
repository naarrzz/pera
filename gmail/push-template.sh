#!/bin/sh
# Pushes Code.gs + appsscript.json (never Key.gs) to the shared "Pera Gmail (template)" project people copy.
set -e
T=$(mktemp -d); cp "$(dirname "$0")/Code.gs" "$(dirname "$0")/appsscript.json" "$T"
printf '{"scriptId":"1R9ghvh8fyH71WW119IsovM4e_UfpYne-CJNBeN3zlHZefACmtS6ViOma","rootDir":""}' > "$T/.clasp.json"
cd "$T" && clasp push -f && rm -rf "$T"
