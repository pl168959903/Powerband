/* The version shown on the page. The release (dev/release.mjs) raises it. After a change run  node dev/files.mjs , which copies it and the list of files into sw.js.
   TRIAL: 0 for what is online. What the user tries out before, on the private page, already has the number that it will be released with, and counts here how often it was changed since: that can be told from NAME. Its line in the table of README.md says what is new */
export const VERSION = '1.39.0';
export const TRIAL = 3;
export const NAME = `v${VERSION}` + (TRIAL ? ` 試用${TRIAL > 1 ? ' ' + TRIAL : ''}` : '');
