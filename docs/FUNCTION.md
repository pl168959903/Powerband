# Function round: things must be where they are on the real vehicle, and do what they do there

Every part has to sit where it sits on the real vehicle and do there what it does in reality. See also SIGNATURE.md: the features a vehicle is recognised by get the finest work.

## Lamps: the material now decides what lights 
| material | lights | use for |
|---|---|---|
| `red` | never | reflectors, unlit parts of a red lens, rear fog lamp, red trim |
| `tail` | with the lights, same under braking | position-only parts of the tail lamp |
| `stop` | only when braking | separate brake lamps, third brake lamp |
| `ledr` | dim with the lights, bright when braking | elements that do both (most bikes, many cars) |
| `led` | whenever the ignition is on | daytime running light only; none on cars that have none (older cars!) |
| `bulb` | with the headlamps | the low beam (that one only: on many bikes just one of two lamps burns) and position lamps |
| `needle` | steady red glow | gauge needles, red marks and warning lamps on the instruments (never `ledr`: they would flash with the brakes) |
| `amber` | never | indicators, side reflectors |
| `clear` `lens` `reflector` | never | high beam, fog, reversing lamp, covers, bowls |
Give each lamp its real division. A glowing part needs an outline like the real one: rings, bars, dots, C or Y shapes, not the entire lens. Every vehicle must have something that lights when braking.
## Exhaust
- `meta['exh']`: ONE entry [x, y, z, inner diameter] for EVERY open end one can see, left and right, at the very mouth; at most 8. A backfire now comes out of all of them. Leave out only dummies that carry no gas.
- `meta['exhd']` (new, optional): list of directions parallel to `exh`, [back, up, right], when ends point different ways; else `exdir` holds for all.
- The hole must be open: dark inside with depth, nothing in front of the mouth, the mouth free of the bumper. Number, spacing, size and side as on the real vehicle; the pipe must really lead there (headers, collector, link pipe, silencer).
## Moving parts (new part groups besides half/full/wf/wr)
- `pop`: pop-up headlamps (rx7, nsx, ae86): lid, housing, bulb, lens in the shut position, right-hand one only (mirrored); meta['pop'] = [pivot x, pivot y, degrees]; they rise with the lights. Positive degrees lift the front (x in world axes: forward +). The bonnet needs a well under the lid.
- `wing`: rear wing that rises with speed (cgt, avent): meta['wing'] = [pivot x, pivot y, degrees, lift in m, from m/s]. Lined up shut at rest.
## Everything else that has a function
Go round the vehicle once and ask of every part "what is it for, and could it do that here?":
- calipers fixed to fork/arm/upright (body), never in the wheel groups; discs, hub, sprocket, nuts turn with the wheel; caliper on the right side of the axle; number of discs right.
- final drive (chain, belt, shaft) on the real side, chain line from output sprocket to rear sprocket, tensioner, guard; single-sided arm on the real side; side stand left and folded up; brake pedal right, gear lever left; levers in front of grips, cables and hoses that end somewhere.
- rider: hands on the grips, feet on the pegs, seat under them, knees at the tank cut-outs, nothing passing through. Car driver's side, steering wheel, wipers' park position and pedals agree.
- mirrors show rearwards and their stalks meet the body; screen in front of the rider; plate where it is mounted; fuel flap, handles, shut lines that would let the door open; hinges.
- intakes open and lead to a radiator, intercooler or duct; vents exit backwards; scoops open forwards; radiator with a fan behind; suspension has travel (wheel clear of arch and fender), shock joins arm and frame.
- tyres: tread direction, contact at y=0, track and rim offset; nothing floats, nothing without a mount.
## Tools
- `python3 func.py <id…>`: open pipe ends found in the mesh against `exh`; lamp parts by material with place and size; what looks wrong.
- `node sc/fn.js <id…>`: quick sheet `out/fn_<id>.jpg` (a few seconds each, several ids in one call): top: rear by day / braking / pipes with a cone where each flame will come out; bottom: rear with lights on / front with ignition only / front with lights on. Compare with the clips. (`sc/fnr.js` is the same in the real scene, slow; the final check does that.)

## Open ends on the real vehicle, from memory (photos and clips decide)
Cars: a80 1, ae86 1, avent 1 (one wide trapezoid with its inner pipes), cgt 2, ek9 1, evo 1, fl5 3, gr86 2, gt350 4, gti 2, gtr 4, h4 1, h6 2 middle, hura 4, i4 2, i5 2 ovals, i6 4, m5 4, mx5 2 side by side right, nsx 2 (or 2 twins, see photos), r34 1, rx7 2 right, rx8 2, v10 3, v12 4, v6 2, v8f 3, v8x 4 middle, yaris 2.
Bikes with more than one: busa 2, f3 3, fat 2, gold 2, gsxs1k 2 stubs, guz 2, int650 2, k16 6 (three each side), nine 2, pv4 2, r3 3, scout 2, sps 2, t120 2, v2 2, vmax 4, w8 2. The others 1 unless your photos show more: a silencer with two holes in its end has two entries.
