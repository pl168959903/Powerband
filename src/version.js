/* The version shown on the page, and the edition of each 3D model: all, except those named after it. The release (dev/release.mjs) raises the number of every file in m/ that has changed, so that only these are fetched again.
   After a change run  node dev/files.mjs , which copies the version and the list of files into sw.js. */
export const VERSION = '1.31.0', MODELS = { all: 10 };
