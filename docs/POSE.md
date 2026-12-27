# Riding position (two-wheelers)
The rider has the right posture and proportions, and seat, handlebar, pegs and grips are where they are on the real motorcycle.

## What has changed in the shared kit
`kit/x_rider.py` no longer uses the hip / shoulder / head you pass in. `kit/x_pose.py` solves them for ONE human build (1.75 m: thigh .435, shank .430, trunk .490, arm .305 + .270) from the **three contact points of your model**: the grip (`b.hand`), the seat surface under the hip (ray onto material `seat`), the sole on the peg (`foot`). So the figure is always the right size and sits on the seat; and when an angle falls outside the range of its class, **a contact point of the MODEL is in the wrong place** - correct the bike, do not bend the rider.
- Your `b.rider(hip, sh, head, foot, …)` call stays; only hip x is used, as the starting guess (the solver moves it along the seat: up to 7 cm, scooters / cruisers / tourers 14 cm). `foot` must be the middle of the sole: supersport = ball of the foot on the peg, so about .055 behind the peg; others .01-.03 behind it; scooters flat on the floorboard. Sole height = top of the peg (rubber) .
- Extra arguments, only when a photograph shows it: `sit=` x of the hip joint, `back=` lean in degrees, `pose=` another class, `raw=True` = your joints untouched.
## Tools
- `tmpf/poses.sh id…` solves without building the figure (seconds per bike) and prints lean / knee / hip / elbow / seat height against the real one and what does not fit. Use this while you move things.
- after a full build: `python3 posepic.py id…` -> `out/pose_<id>.jpg`: model from the side with the triangle and joints, your bike's own side photo, a real rider of the class. LOOK at it.
## What to put right, per motorcycle
1. **Seat height** (rider's part, lowest point) = the real figure (`SEAT` in x_pose.py), **shape as on the photo**: scooped rider's part, step up to the pillion pad, narrow front between the thighs, pillion pad / hump as on the real one, seams, side panels meeting it without gap; thickness of the padding. One-piece bench on retro bikes, low bucket on cruisers.
2. **Handlebar**: position and height of the grips against the tank top and the front axle as on the side photo, width as real (sport clip-ons 0.62-0.70 m overall below or at the top yoke, naked 0.75-0.80 m, adventure 0.85-0.95, cruiser pulled back), sweep; grips 12-13 cm long, 32-34 mm thick; levers in front of the grip at finger distance (5-7 cm), pointing slightly down in line with the forearm; switch blocks and master cylinder inside the grip; bar ends.
3. **Pegs**: position against swingarm pivot and seat as on the photo (sport high and set back, naked under the seat, cruiser forward, retro mid), heel plate, brake pedal right / gear lever left with their tips under the toes.
4. **Rider**: sole on the peg, palms round the grips, knees against the tank (not in it, not floating), seat of the trousers on the seat, chest not in the tank, helmet not in the screen. No cloth through the bodywork.
5. Fit = no line in "what does not fit", or a line you can explain from the side photo of the real bike.
