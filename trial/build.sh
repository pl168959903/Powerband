#!/bin/bash
# Fetches three.js and puts what the trial needs into lib/ (file by file, only made smaller, nothing bundled).  ./build.sh [version]
set -e; cd "$(dirname "$0")"; V=${1:-0.188.0}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; OUT=$PWD/lib
(cd "$T" && npm init -y >/dev/null && npm i --silent --ignore-scripts=false "three@$V" esbuild >/dev/null); rm -rf lib; mkdir -p lib
node - "$T" "$OUT" <<'JS'
const fs = require('fs'), path = require('path'), [T, OUT] = process.argv.slice(2), es = require(T + '/node_modules/esbuild'), J = T + '/node_modules/three/examples/jsm/', seen = new Set();
const small = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, es.transformSync(fs.readFileSync(from, 'utf8'), { minify: true, legalComments: 'inline', target: 'es2022' }).code); };
const add = f => { if (seen.has(f)) return; seen.add(f); small(J + f, OUT + '/' + f); for (const m of fs.readFileSync(J + f, 'utf8').matchAll(/from '(\.[^']+)'/g)) add(path.posix.join(path.posix.dirname(f), m[1])); };
for (const n of ['GTAO', 'SSR', 'TRAA', 'Bloom', 'ReprojectedBeauty']) add(`tsl/display/${n}Node.js`); for (const n of ['three.webgpu.js', 'three.nodes.js', 'three.core.js', 'three.tsl.js']) small(T + '/node_modules/three/build/' + n, OUT + '/' + n);
console.log([...seen].length + 4, 'files,', Math.round([...seen, 'three.webgpu.js', 'three.nodes.js', 'three.core.js', 'three.tsl.js'].reduce((s, f) => s + fs.statSync(OUT + '/' + f).size, 0) / 1024), 'KB');
JS
