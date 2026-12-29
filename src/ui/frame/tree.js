/* The interface is a tree, and the program is laid out like it: the frame > a page > a view > what belongs to that view. A node says what it offers; what stands on the screen is what the nodes in use offer, from the top down. So a thing is added where it belongs and nowhere else.
   node     { id, name, html, boot(), below: [branch], settings: [setting], actions: [action], note }      all but id and name may be missing
   branch   { id, name, icon, show: 'pictures' | 'list' | 'tabs', of: [node], now(), go(id), picture(node), narrow, settled }      one node of `of` is in use. Without now and go it is remembered here. settled: the settings of that node stand in the menu of the choice, not in the one for settings
   setting  { id, name, kind: 'slide' | 'pick', inline, brief, when() … }      get(), set(v), or else it is kept with the settings of the views and places (state.js). brief: its value stands on the button of the settings
   action   { id, name, icon, main, run(), on(), stop, when() }          on: it is under way; stop: its name meanwhile
   A name may be a function. */
export const text = x => typeof x === 'function' ? x() : x;
export const chosen = b => { const id = String(b.now ? b.now() : b.at); return b.of.find(n => n.id === id) || b.of[0]; };
/* the node and everything in use below it; the node and everything below it at all */
export const inUse = n => [n, ...(n.below || []).flatMap(b => inUse(chosen(b)))];
export const all = n => [n, ...(n.below || []).flatMap(b => b.of.flatMap(all))];
