/* The version shown on the page. Every version that the user gets to see has a number of its own, also on the private page: the middle one is a set of new things, the last one how often that set was changed since. The release (dev/release.mjs) takes the one he agreed to. After a change run  node dev/files.mjs , which copies it and the list of files into sw.js */
export const VERSION = '1.42.1';
export const NAME = `v${VERSION}`;
