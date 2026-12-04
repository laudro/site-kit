#!/bin/sh
# Proves the packed tarball holds only what it should: dist/**, README.md, LICENSE, CHANGELOG.md and
# package.json. No src, tests or config, no workspace: ranges, and no import of @laudrohq/contracts
# (it is bundled). @laudrohq/sdk stays an import. Needs `pnpm build` first. Run from the repo root: sh scripts/check-pack.sh
set -eu

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

(cd "$root" && pnpm pack --pack-destination "$tmp" >/dev/null)
tgz="$(ls "$tmp"/laudrohq-site-kit-*.tgz)"
bad="$(tar tzf "$tgz" | sed 's#^package/##' | grep -v -E '^(dist/.+|README\.md|LICENSE|CHANGELOG\.md|package\.json)$' || true)"
if [ -n "$bad" ]; then
  echo "FAIL: unexpected files in the tarball:" >&2
  echo "$bad" >&2
  exit 1
fi
for need in README.md LICENSE package.json dist/index.js dist/index.d.ts dist/server.js dist/server.d.ts dist/client.js dist/client.d.ts dist/messages/en.json dist/messages/et.json; do
  if ! tar tzf "$tgz" | grep -qx "package/$need"; then
    echo "FAIL: $need is missing from the tarball" >&2
    exit 1
  fi
done
tar xzf "$tgz" -C "$tmp"
if grep -q 'workspace:' "$tmp/package/package.json"; then
  echo "FAIL: workspace: range in package.json" >&2
  exit 1
fi
if grep -rqE "['\"]@laudrohq/contracts['\"/]" "$tmp/package/dist"; then
  echo "FAIL: dist imports @laudrohq/contracts; it must be bundled" >&2
  exit 1
fi
if grep -q '"@laudrohq/contracts"' "$tmp/package/package.json" && node -e 'const p=require(process.argv[1]);process.exit((p.dependencies||{})["@laudrohq/contracts"]?0:1)' "$tmp/package/package.json"; then
  echo "FAIL: @laudrohq/contracts is a runtime dependency; it must stay a dev dependency" >&2
  exit 1
fi
# Every path in exports and types must be a file in the tarball (npm ignores publishConfig.exports).
missing="$(node -e '
const fs = require("fs"), path = require("path");
const dir = process.argv[1];
const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
const paths = [p.types];
for (const e of Object.values(p.exports)) paths.push(...(typeof e === "string" ? [e] : Object.values(e)));
const has = (f) => {
  if (!f) return false;
  if (!f.includes("*")) return fs.existsSync(path.join(dir, f));
  const [pre, post] = f.split("*");
  const d = path.join(dir, pre.endsWith("/") ? pre : path.dirname(pre));
  return fs.existsSync(d) && fs.readdirSync(d).some((n) => n.endsWith(post));
};
console.log(paths.filter((f) => !has(f)).join(" "));
' "$tmp/package")"
if [ -n "$missing" ]; then
  echo "FAIL: exports or types point at missing files: $missing" >&2
  exit 1
fi
echo "site-kit tarball ok"
