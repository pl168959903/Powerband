/* The vehicle in the picture: how large it is, how fast it goes, and the lights it carries. */
import * as T from '../../../../three.js';
import { shared } from '../tools/nodes.js';

export const Vehicle = {
  /* 1: it is in the picture, 0: it is not, and throws no shade */
  there: shared(1),
  /* metres a second */
  speed: shared(0),
  /* half its length, its height, half its width */
  half: shared(new T.Vector3(2.2, 0.95, 0.9)),
  /* its headlamps, its tail lamps and a flame from the exhaust: how strong, and where */
  head: shared(0),
  headAt: shared(new T.Vector3(2, 0.65, 0.62)),
  tail: shared(0),
  tailAt: shared(new T.Vector3(-2, 0.8, 0.6)),
  flash: shared(0),
  flashAt: shared(new T.Vector3()),
  flashColour: shared(new T.Color(1, 0.55, 0.22))
};

/* another one.  half: three figures.  head, tail: where its lamps are */
export function setVehicle({ half, head, tail }) {
  Vehicle.half.value.set(...half);
  Vehicle.headAt.value.copy(head);
  Vehicle.tailAt.value.copy(tail);
}
export function setThere(there) {
  Vehicle.there.value = there ? 1 : 0;
}
export function setSpeed(speed) {
  Vehicle.speed.value = speed;
}
export function setLit(head, tail) {
  Vehicle.head.value = head;
  Vehicle.tail.value = tail;
}
/* at: where the flame is; nothing: where it was */
export function setFlash(strong, at) {
  Vehicle.flash.value = strong;
  if (at) Vehicle.flashAt.value.copy(at);
}
/* does f with some of these lights off */
const off = names => f => {
  const was = names.map(n => Vehicle[n].value);
  for (const n of names) Vehicle[n].value = 0;
  try {
    return f();
  } finally {
    names.forEach((n, i) => {
      Vehicle[n].value = was[i];
    });
  }
};
export const withoutLamps = off(['head', 'tail']),
  withoutFlash = off(['flash']);
