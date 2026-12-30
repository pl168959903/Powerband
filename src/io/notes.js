/* data/notes.json, the versions so far: see ui/notes.js. Read when somebody wants to see it */
let got = null;
export const notes = () => got ||= fetch('data/notes.json').then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).catch(e => { got = null; throw e; });
