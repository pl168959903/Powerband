/* What only the places themselves ask for, and the renderer knows nothing of: in figures, like those of render/inputs/. */
import * as T from '../../../three.js';
import { black, tint, shared } from '../render/tools/nodes.js';

export const Mood = {
  /* how bright the lights far away are: a town at night */
  town: shared(0),
  /* 1: the road is hot */
  hot: shared(0),
  /* how strong the lamps of the street are, 0 off: for what shines by itself as they do */
  street: shared(0),
  /* from which figure of the noise on there are clouds (x), from which they are thick (y), how much they cover (z), how blotchy an overcast sky is (w); their colours away from the sun and towards it */
  clouds: shared(new T.Vector4()),
  shaded: black(),
  lit: black()
};

const BLACK = [0, 0, 0];

/* p: the light of a place, as in src/README.md (加一個場景) */
export function setMood({ town, hot, lamps, cloud, clouds }) {
  Mood.town.value = town || 0;
  Mood.hot.value = hot || 0;
  Mood.street.value = lamps?.street || 0;
  Mood.clouds.value.set(...(cloud || [0, 1, 0, 0]));
  tint(Mood.shaded, clouds?.[0] || BLACK);
  tint(Mood.lit, clouds?.[1] || BLACK);
}
