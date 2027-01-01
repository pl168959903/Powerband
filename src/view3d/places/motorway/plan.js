/* Where things stand along the motorway, metres */

/* the lamp posts stand in the middle, with a lamp on either side: metres.  What else there is along the 3000 m until all comes again: bridges, frames over the road with three signs, posts with one, boards of lamps; and where walls keep the noise from the houses. The listener stands at 0, 600, 1200 ..: whatever has a post on that side is at least 150 m away from there */
export const POSTS = { every: 50, first: 20 },
  BRIDGES = [150, 1350, 2250],
  FRAMES = [
    [420, 'down', 'bridge', 'mid'],
    [930, 'bridge', 'down', 'off'],
    [2020, 'loop', 'air', 'mid'],
    [2720, 'down', 'bridge', 'off']
  ],
  ARMS = [
    [60, 'far'],
    [1080, 'loop'],
    [1700, 'far'],
    [2160, 'bridge']
  ],
  BOARDS = [270, 1590],
  WALLS = [
    [190, 262],
    [440, 560],
    [780, 1040],
    [1400, 1660],
    [2080, 2232],
    [2560, 2900]
  ];
/* how high the land is beside the road */
export const up = z =>
  z < -27 ? Math.min(5.5, (-27 - z) * 0.3) + Math.max(0, -48 - z) * 0.05 : z > 6.4 ? Math.min(3.2, (z - 6.4) * 0.16) + Math.max(0, z - 40) * 0.06 : 0;
