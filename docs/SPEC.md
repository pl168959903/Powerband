# Vehicle modelling spec

Goal: 3D models of real vehicles for a browser engine simulator. **Looking like the real vehicle comes first.** Seen from: behind (3 to 5 m), the driver's or rider's eye, and a roadside long-lens camera that follows the vehicle past (all sides). It must be recognisable as that exact model from the rear three-quarter, the side and the front three-quarter, with the right proportions, lamps, windows, vents, wheels, exhaust and factory colour.

- `kit/kit.py` surfaces and cutting; `kit/carlib.py` car parts, wheels, tyres, `Car`; `kit/bikelib.py` motorcycle parts, `Bike`. Worked examples: `cars/avent.py`, `bikes/gsxr1k.py`. Helpers shared by several vehicles are in `kit/x_*.py`.
- `cars.json`, `bikes.json`: published dimensions (mm), tyres, colours, exhaust, features. `unsure` lists fields that are guesses: use your own knowledge of the vehicle where it is better.
- Reference photos are not part of this branch.

You write for each vehicle: `cars/<id>.py` or `bikes/<id>.py` (ending in `if __name__ == '__main__': print(c.save('web/m/<id>.bin'))`) and `looks/<id>.json` (colours). Build and render: `./mk <id> [views] [nophoto]` → `out/<id>.jpg` (views: side,left,rear,front,back,nose,top,chase,close,wheel; the photos are added underneath). Look at the sheet with the Read tool and compare with the photos. Do 2 to 4 rounds per vehicle; stop when it is clearly that model and nothing looks broken.

## Axes and units
Metres. While modelling: x runs back from the nose (0 = foremost point, L = rearmost), y up from the road, z out to the right side. Model the half with z >= 0 in `.half` (mirrored automatically); anything not symmetric goes in `.full`. In the finished file +x is ahead.

## Cars
`Car(id, L, wb, front axle x, front track, rear track, front tyre, rear tyre)`. Check L = front overhang + wb + rear overhang.
- **Body = one `net`**: rings (rows) from the bottom edge up to the centre line, each ring running from the middle of the nose (z = 0) round the front corner, along the side, round the rear corner to the middle of the tail (z = 0). Same number of columns in every ring and column k at roughly the same place in all rings: nose middle, nose, front corner, before front wheel, front axle, behind front wheel, door, before rear wheel, rear axle, behind rear wheel, rear corner, tail, tail middle. The surface passes through every point. Typical rings: bottom edge, sill/bumper fullest line, mid door (character line), upper side, shoulder (belt line and bonnet/boot edge), inner bonnet, near centre, centre line (z = 0; it also runs under the cabin). `crease={ring: 0..1}` makes a ring a sharp line; `fair` smooths ripples. Keep values changing evenly: a point 1 cm off shows as a dent in the reflections.
- Width: fullest at the axles, waist at the doors; sides lean in above the shoulder. The front and rear corners are well rounded in plan (z at the corner column is 80 to 90 % of half the width). The bumper line, not the shoulder, is usually foremost.
- **Cabin = second `net`** (5 rings: glass foot, middle, roof edge, inner roof, roof centre line) running from the middle of the windscreen foot round the side to the middle of the rear window foot. A saloon or hatchback needs columns at the A pillar, B pillar, C pillar. The roof edge ring creased 0.5 to 0.8. Leave a real tumblehome (roof half width about 0.55 to 0.62 against 0.72 to 0.80 at the glass foot). Then `stamp` the windscreen (view 'top' or 'front'), side windows ('side'), rear window ('top' or 'rear') as 'glass'. **Trace the side-window outline carefully: it is what people recognise.** Leave pillars in paint; black pillars 'gloss'.
- `c.cabin(M, base outline, floor, sx, dash, wheel, roofy, rear)` empties the body under the glass and adds seats, dashboard, steering wheel. Left-hand drive unless told otherwise (`left=False` for ae86, ek9, r34).
- `stamp(M, view, outline, material, depth, r, wall, where, bevel, lim)` cuts the outline exactly. Lamps, grilles, intakes, windows, number-plate recess, lower black trim, vents. depth > 0 pushes in. For lamps wrapping round a corner use the view that sees most of it, `lim=-1` and a `where` that keeps it to that end of the car, else the edge is ragged. Order: bump/crest first, then stamps, then `line`, then `c.arches`.
- Lamps are what makes the face: 'lens' recess with ball 'reflector' or 'bulb' projectors and `line(..., 'led')` strips; rear: 'red' lens areas, 'ledr' lit strips, 'amber', 'clear'. Real shapes, real count.
- `line` draws panel gaps (5 mm, 'gap'): bonnet edge, doors, boot lid, bumper joints, fuel flap; trims in 'chrome', 'gloss', 'rubber'. `crest` for body lines, `bump` for arch flares and bonnet bulges.
- `c.arches(M, (x, y, radius), (x, y, radius))`: radius = tyre radius + 3 to 5 cm; y = tyre radius + 0 to 3 cm.
- `c.wheels(front, rear, disc radii, calliper materials)`; wheel dict: n, kind = single, twin, Y, mesh, swept, wire, full, or `arms=[[(t 0 hub..1 rim, angle, width, dish 0..1), …], …]`; mat 'rim' (colour from looks) or 'rim2', 'chrome'. Match the real design and spoke count.
- `c.exhaust([(x, y, z, d), …], shape=, w=, mat=)`: list **every** outlet on both sides, x at the rear edge of the pipe (slightly proud of or level with the bumper). Flames come out there, so it must be right.
- Wings: `foil` blades, `plate` end plates and stands. Rear diffuser fins, mirrors (`mirror_shell` + foot on the door), door handles, wiper, badge-free. No brand names or logos.
- `c.floor()`, `c.meta['eye'] = [x, y, z]` = driver's eye (z negative on the left), a few cm in front of the head restraint, 5 to 12 cm below the roof lining.

## Motorcycles and scooters
`Bike(id, L, wb, front axle x, front tyre, rear tyre)`; x = 0 at the foremost point (usually the tyre: front axle x = tyre radius, or a little more if the nose or mudguard reaches further).
- Order: wheels, fork (sets the steering line), bars (sets the hand position), frame, swingarm, engine (`inline`, `vtwin`; returns exhaust ports), pipes, can, chain or belt or shaft, shock, tank (`body` sections), seat, tail, nose (`net(..., sym=False)` half shells or `body`), `panel` fairings traced in the side view with depth points, screen, mudguards, mirrors, instruments, number plate, indicators, pegs, rider last.
- Engine type, cylinder count and lean must be right, with cooling fins on air-cooled ones; the frame type too (twin spar, trellis = many `tube`s, cradle, backbone). Naked bikes show all of this: give them a radiator, header pipes, covers, hoses.
- Silencer(s): `b.can(path, radius, …)` adds the outlet to the flame positions. For outlets built by hand add `[x, y, z, d]` to `b.meta['exh']`.
- `b.rider(hip, shoulder, head, foot, …)`: posture as on the real bike (superbike crouched, naked slightly forward, cruiser upright with feet forward, scooter seated with feet on the boards and knees in front). Hip sits on the seat (joint about 9 cm above it); arms and legs must reach naturally; helmet above and in front of the shoulders. It sets the eye. Vary suit and helmet colours to suit the bike.
- Rear mudguard, plate at the end of the holder, chain guard, side stand, brake lines, axle nuts: small parts are what make it look real.
- Scooters: front apron with leg shield (`net` or `body`), flat or stepped floor, body under the seat, long seat, engine and belt case as part of the swingarm on the left, silencer on the right, small wheels.

## Materials
paint, paint2, paint3, paint4 (colours in looks), glass (see-through), tint (black glass), screen (clear windscreen), gloss, black, rubber, gap, well, grey, grille (honeycomb), carbon, seat, leather, inside, skin, skin2 (rider's suit), tyre, rim, rim2, chrome, metal, alu, dark, titan, burnt, gold, frame, case (engine), spring, disc, caliper, exh, mirror, red, ledr, amber, clear, lens, reflector, led, bulb, plate, white, dash.
`looks/<id>.json`: hex (main colour), finish 'solid' | 'metal' | 'pearl' | 'matt', hex2/finish2, hex3/finish3, hex4, rim, rimM (0..1 metal), rimR (roughness), rim2, caliper, frame, frameM, case, spring, seat, suit, suit2. Colours are daylight sRGB; choose them a little deeper than a photo in the sun looks. White paint about #E4E5E3, black about #0E0F11.

## Size and checks
Aim for 150 to 320 KB per file; never above 380 KB (raise `step` to .035–.04 on large calm surfaces). Before you finish a vehicle check: silhouette against the photo or the dimensions; no holes, no black shards, no floating or intersecting parts, no ragged lamp edges; tyres touch y = 0; both sides present; every exhaust outlet listed; eye set.
