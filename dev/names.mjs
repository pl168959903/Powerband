/* Which parts of three.js the page and its tests use (T.Mesh, or the names between the braces of an import), and which are in three.js at the top of the repository. For dev/three.mjs and dev/files.mjs */
import fs from 'fs'; import path from 'path';
const NAME = '[A-Za-z_$][\\w$]*';
export function used(root) {
  const all = new Set(); for (const dir of ['src', 'dev', 'check']) for (const f of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (!/\.m?js$/.test(f)) continue; const t = fs.readFileSync(path.join(root, dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''); if (!t.includes('three.js\'')) continue;
    for (const [, n] of t.matchAll(new RegExp(`(?<![\\w$.])T\\.(${NAME})`, 'g'))) all.add(n); for (const [, l] of t.matchAll(/import \{([^}]*)\} from '[^']*\bthree\.js'/g)) for (const n of l.split(',')) if (n.trim()) all.add(n.trim().split(/\s/)[0]);
  } return [...all].sort();
}
export const given = root => new Set([...fs.readFileSync(path.join(root, 'three.js'), 'utf8').matchAll(/export\s*\{([^}]*)\}/g)].flatMap(([, l]) => l.split(',').map(q => q.trim().split(/\s+as\s+/).pop())));
