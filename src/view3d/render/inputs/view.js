/* What the camera shows, and showed the time before. Every surface asks this to tell how far it has moved in the picture. */
import * as T from '../../../../three.js';
import { shared } from '../tools/nodes.js';

/* now, was: from the world to the picture, and as it was for the picture before (without the small shift that smooths the edges, screen/settle.js).  moved: metres the road moved since, since: seconds */
export const View = {
  now: shared(new T.Matrix4()),
  was: shared(new T.Matrix4()),
  moved: shared(0),
  since: shared(0)
};
