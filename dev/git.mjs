/* What the programs in this folder ask of git: what is new against the version online, and a picture of the folder as it stands now, as a commit that no branch knows of. So tests and a release can go on with that picture while the work in the folder does not stop. */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

export const run = (c, a, o = {}) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...o });
export const git = (...a) => run('git', ['-c', 'core.quotepath=false', ...a]).trim();
export const lines = s => s.split('\n').filter(Boolean);

/* what the web site is made of, what only people read, and what the work needs */
const LIVE = /^(index\.html|[^/]+\.css|manifest\.webmanifest|sky\.bin|[^/]+\.js|(src|check|m|lines|fonts|data|icons)\/.*)$/;
const DOCS = /\.md$|LICENSE/;
const WORK = /^(dev|\.github)\/|^(\.nojekyll|car\.sh)$/;

export const isLive = f => LIVE.test(f);
export const isDocs = f => DOCS.test(f);
/* every file that is not as it is online, those that are gone included */
export const changed = () => [
  ...new Set([...lines(git('diff', '--name-only', '--no-renames', 'origin/main')), ...lines(git('ls-files', '--others', '--exclude-standard'))])
];
/* This repository is public: whatever is none of the three kinds, a photograph for instance, must not get there */
export const stray = () => changed().filter(f => fs.existsSync(f) && !LIVE.test(f) && !DOCS.test(f) && !WORK.test(f));

/* the folder as it is, as a commit on top of what is checked out; gives back its name. Neither the branch nor what is staged changes */
export function snapshot(...message) {
  const index = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pb-index-')), 'index'),
    at = (...a) => run('git', a, { env: { ...process.env, GIT_INDEX_FILE: index } }).trim();
  at('read-tree', 'HEAD');
  at('add', '-A');
  const tree = at('write-tree');
  fs.rmSync(path.dirname(index), { recursive: true, force: true });
  return git('commit-tree', tree, '-p', 'HEAD', ...message.flatMap(m => ['-m', m]));
}
/* every file in a commit and the name of its content */
export const contents = commit => new Map(lines(git('ls-tree', '-r', commit)).map(l => [l.slice(l.indexOf('\t') + 1), l.split(/\s/)[2]]));
