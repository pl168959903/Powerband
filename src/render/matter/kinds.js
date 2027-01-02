/* The kinds of material that places are made of, and the coloured glass of the lamps of vehicles. A place says of a surface what it looks like (colour, gloss, relief) and which kind it is; what light does to that kind stands here, once for all places.
     metal     0 .. 1, how much of it is bare metal: its colour then tints what it mirrors
     through   light comes through it from behind: leaves, blades of grass, cloth. bend: how much that light is spread, power: how narrow the bright spot around the sun is, scale, all: how strong in that spot and everywhere
     dark      it only shines by itself and takes no light: lamps, screens, the sky */
export const KINDS = {
  dull: {}, // stone, concrete, plaster, paint, wood, plastic
  steel: { metal: 0.55 }, // galvanised or painted steel, worn
  leaf: { through: { bend: 0.3, power: 3, scale: 0.14, all: 0.03 } }, // leaves and grass
  cloth: { through: { bend: 0.1, power: 2, scale: 0.15, all: 0.08 } }, // sails, flags, awnings
  light: { dark: true },
  lens: { through: { bend: 0.35, power: 2, scale: 0.32, all: 0.1 } } // the coloured plastic of lamps: the sun makes all of it shine, also where it does not fall on it straight
};
/* gloss, as places give it: 0 dull .. 1 like a wet stone. Roughness as three.js takes it */
export const roughOf = gloss => gloss.mul(-0.62).add(0.92);
