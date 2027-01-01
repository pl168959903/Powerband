/* People: a few figures of few triangles, standing and sitting, whole rows of them in the stands */
import * as T from '../../../../three.js';
import { dot, floor, fract, fwidth, log2, max, min, mix, mod, normalize, select, smoothstep, step, texture, vec2, vec3, vec4 } from '../../../../three.js';
import { hash } from '../../math.js';
import { crisp } from '../../render/detail/crisp.js';
import { Air } from '../../render/inputs/air.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { chance, sq } from '../../render/tools/nodes.js';
import { by, size } from './shapes.js';
import { TEAMS } from './teams.js';

/* ---------- people ----------
   One picture, 16 by 2: above, people on their seats and two empty seats (each .56 by 1.12 m); below, people who stand (.9 by 1.8 m): 0-4 visitors, 5-6 marshals, 7-10 a crew, 11-12 photographers, 13-15 visitors with their arms up. What is painted in pure magenta takes the colour of a shirt, in pure cyan that of the seats */
export const STANDS = { visitor: [0, 5], marshal: [5, 2], crew: [7, 4], photo: [11, 2], glad: [13, 3] };
function people() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d');
  let q = 5;
  const r = () => hash(q++ * 0.917),
    SKIN = ['#d9a883', '#c98f69', '#a86f4b', '#6f4630', '#e2b694'],
    HAIR = ['#1d1713', '#2e2118', '#4a3322', '#8a6a42', '#15120f', '#6b6660'],
    LEGS = ['#24262b', '#33363d', '#3b3a36', '#565149', '#1b1d22', '#6e675a'],
    pick = l => l[Math.floor(r() * l.length)],
    key = v => `rgb(${v | 0},0,${v | 0})`,
    dark = (h, k) => {
      const n = parseInt(h.slice(1), 16);
      return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map(v => (v * k) | 0)})`;
    };
  /* a limb, thick at one end and thin at the other */
  const limb = (x0, y0, x1, y1, a, b, ink) => {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1,
      nx = -(y1 - y0) / l,
      ny = (x1 - x0) / l;
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x0 + nx * a, y0 + ny * a);
    g.lineTo(x1 + nx * b, y1 + ny * b);
    g.lineTo(x1 - nx * b, y1 - ny * b);
    g.lineTo(x0 - nx * a, y0 - ny * a);
    g.fill();
    g.beginPath();
    g.arc(x0, y0, a, 0, 7);
    g.arc(x1, y1, b, 0, 7);
    g.fill();
  };
  const head = (x, y, R, skin, what) => {
    const hair = pick(HAIR);
    g.fillStyle = dark(skin, 0.72);
    g.fillRect(x - R * 0.42, y + R * 0.5, R * 0.84, R * 1.1);
    if (what === 2) {
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x, y + R * 0.35, R * 1.12, R * 1.45, 0, 0, 7);
      g.fill();
    }
    const f = g.createLinearGradient(x - R, 0, x + R, 0);
    f.addColorStop(0, dark(skin, 0.78));
    f.addColorStop(0.4, skin);
    f.addColorStop(1, dark(skin, 0.66));
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(x, y, R * 0.8, R * 1.05, 0, 0, 7);
    g.fill();
    g.fillStyle = dark(skin, 0.5);
    g.fillRect(x - R * 0.5, y - R * 0.12, R * 0.34, R * 0.16);
    g.fillRect(x + R * 0.16, y - R * 0.12, R * 0.34, R * 0.16);
    g.fillRect(x - R * 0.22, y + R * 0.48, R * 0.44, R * 0.1);
    if (what === 1) {
      g.fillStyle = r() > 0.5 ? key(210) : '#22252b';
      g.beginPath();
      g.ellipse(x, y - R * 0.42, R * 0.92, R * 0.74, 0, Math.PI, 0);
      g.fill();
      g.fillRect(x - R * 0.95, y - R * 0.5, R * 1.9, R * 0.2);
    } else if (what === 3) {
      g.fillStyle = key(215);
      g.beginPath();
      g.ellipse(x, y - R * 0.08, R * 1.08, R * 1.22, 0, 0, 7);
      g.fill();
      g.fillStyle = '#101216';
      g.beginPath();
      g.ellipse(x, y - R * 0.02, R * 0.82, R * 0.4, 0, 0, 7);
      g.fill();
    } else {
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x, y - R * 0.38, R * 0.9, R * 0.78, 0, Math.PI, 0);
      g.fill();
      g.fillRect(x - R * 0.88, y - R * 0.45, R * 0.24, R * 0.5);
      g.fillRect(x + R * 0.64, y - R * 0.45, R * 0.24, R * 0.5);
    }
    if (r() > 0.72 && what !== 3) {
      g.fillStyle = '#0c0d10';
      g.fillRect(x - R * 0.66, y - R * 0.2, R * 1.32, R * 0.28);
    }
  };
  /* a trunk, its light from above and the left */
  const trunk = (x, top, foot, a, b, ink) => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x - a * 0.45, top);
    g.quadraticCurveTo(x - a, top + 2, x - a * 1.02, top + a * 0.5);
    g.lineTo(x - b, foot);
    g.lineTo(x + b, foot);
    g.lineTo(x + a * 1.02, top + a * 0.5);
    g.quadraticCurveTo(x + a, top + 2, x + a * 0.45, top);
    g.fill();
  };
  const tone = (x, a, y0, y1, v) => {
    const f = g.createLinearGradient(x - a, y0, x + a, y1);
    f.addColorStop(0, key(v));
    f.addColorStop(0.45, key(v * 0.86));
    f.addColorStop(1, key(v * 0.5));
    return f;
  };
  for (let i = 0; i < 16; i++) {
    // on their seats: 228 pixels are a metre, the lower edge is .22 m above the floor
    g.save();
    g.beginPath();
    g.rect(i * 128, 0, 128, 256);
    g.clip();
    const x = i * 128 + 64,
      f = g.createLinearGradient(0, 118, 0, 236);
    f.addColorStop(0, 'rgb(0,215,215)');
    f.addColorStop(0.7, 'rgb(0,150,150)');
    f.addColorStop(1, 'rgb(0,70,70)');
    g.fillStyle = f;
    g.beginPath();
    g.roundRect(x - 50, 120, 100, 92, 14);
    g.fill();
    g.fillStyle = 'rgb(0,235,235)';
    g.beginPath();
    g.roundRect(x - 48, 196, 96, 20, 9);
    g.fill();
    g.fillStyle = 'rgb(0,60,60)';
    g.fillRect(x - 44, 216, 88, 26);
    if (i < 14) {
      const skin = pick(SKIN),
        leg = pick(LEGS),
        lean = (r() - 0.5) * 12,
        top = 74 + r() * 12,
        a = 38 + r() * 9,
        v = 205 + r() * 45,
        up = i === 4 || i === 9,
        clap = i === 7,
        wave = i === 11,
        hx = x + lean;
      for (const s of [-1, 1]) {
        limb(x + s * 17, 204, x + s * (24 + r() * 8), 214, 17, 16, leg);
        limb(x + s * 26, 216, x + s * 24, 256, 13, 11, dark(leg.slice(0, 7), 0.7));
      }
      trunk(hx, top, 206, a, a * 0.82, tone(hx, a, top, 206, v));
      g.strokeStyle = 'rgba(0,0,0,.28)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(hx - a * 0.3, top + 40);
      g.quadraticCurveTo(hx, top + 60, hx + a * 0.5, top + 52);
      g.moveTo(hx - a * 0.6, 188);
      g.quadraticCurveTo(hx, 200, hx + a * 0.6, 186);
      g.stroke();
      const bare = r() > 0.45;
      for (const s of [-1, 1]) {
        const sx = hx + s * (a - 5),
          sy = top + 17,
          raise = up || (wave && s > 0);
        const [ex, ey, wx, wy] = raise
          ? [sx + s * 12, top + 2, sx + s * (2 + r() * 8), top - 48]
          : clap
            ? [sx + s * 5, top + 62, hx + s * 7, top + 42]
            : i % 3
              ? [sx + s * 6, top + 66, hx + s * (8 + r() * 14), 190 + r() * 10]
              : [sx + s * 4, top + 62, hx - s * 14, top + 60 + s * 5];
        limb(sx, sy, ex, ey, 12, 9, key(v * (s < 0 ? 0.95 : 0.62)));
        limb(ex, ey, wx, wy, 8, 6, bare ? dark(skin, s < 0 ? 0.95 : 0.7) : key(v * (s < 0 ? 0.85 : 0.55)));
        g.fillStyle = skin;
        g.beginPath();
        g.arc(wx, wy, 7.5, 0, 7);
        g.fill();
        if (wave && s > 0) {
          g.fillStyle = '#5b564c';
          g.fillRect(wx - 1.5, wy - 44, 3, 48);
          g.fillStyle = key(245);
          g.fillRect(wx + 1, wy - 44, 30, 22);
        }
      }
      if (i === 2 || i === 12) {
        g.fillStyle = '#0d0f12';
        g.fillRect(hx - 9, top + 34, 18, 28);
      }
      head(hx + (r() - 0.5) * 5, top - 25, 24, skin, [0, 1, 2][Math.floor(r() * 3)]);
    }
    g.restore();
  }
  for (let i = 0; i < 16; i++) {
    // standing: 142 pixels are a metre
    g.save();
    g.beginPath();
    g.rect(i * 128, 256, 128, 256);
    g.clip();
    const x = i * 128 + 64,
      Y = m => 510 - m * 142,
      crew = i > 6 && i < 11,
      marshal = i === 5 || i === 6,
      photo = i === 11 || i === 12,
      glad = i > 12,
      skin = pick(SKIN),
      v = 200 + r() * 45,
      leg = marshal ? '#d2581a' : crew ? null : pick(LEGS),
      wide = (r() - 0.5) * 8,
      top = Y(1.47),
      hip = Y(0.9),
      a = 27 + r() * 4,
      ink = marshal ? '#e0641c' : null,
      tint = k => (ink ? dark(ink, k) : key(v * k));
    for (const s of [-1, 1]) {
      const kx = x + s * (12 + r() * 4),
        fx = x + s * (13 + r() * 5 + wide * 0.4),
        col = k => (leg ? dark(leg, k) : key(v * 0.62 * k));
      limb(x + s * 11, hip, kx, Y(0.48), 13, 9.5, col(s < 0 ? 1 : 0.72));
      limb(kx, Y(0.48), fx, Y(0.08), 9.5, 7, col(s < 0 ? 0.92 : 0.66));
      limb(fx - 2, Y(0.035), fx + s * 6, Y(0.03), 6, 5, '#17181b');
      if (marshal || crew) {
        g.fillStyle = marshal ? '#d8d6c8' : 'rgba(255,255,255,.55)';
        g.fillRect(kx - 10, Y(0.36), 20, 5);
      }
    }
    const f = ink
      ? (() => {
          const f = g.createLinearGradient(x - a, 0, x + a, 0);
          f.addColorStop(0, ink);
          f.addColorStop(1, dark(ink, 0.55));
          return f;
        })()
      : tone(x, a, top, hip, v);
    trunk(x, top, hip + 8, a, a * 0.78, f);
    if (marshal || crew) {
      g.fillStyle = marshal ? '#d8d6c8' : 'rgba(255,255,255,.6)';
      g.fillRect(x - a * 0.86, Y(1.14), a * 1.72, 6);
    }
    if (photo) {
      g.fillStyle = '#c9c23a';
      g.fillRect(x - a * 0.9, top + 8, a * 0.62, 66);
      g.fillRect(x + a * 0.28, top + 8, a * 0.62, 66);
    }
    for (const s of [-1, 1]) {
      const sx = x + s * (a - 3),
        sy = Y(1.4),
        [ex, ey, wx, wy] =
          glad && (s > 0 || i === 14)
            ? [sx + s * 13, Y(1.5), sx + s * 9, Y(1.74)]
            : photo
              ? [sx + s * 9, Y(1.18), x + s * 9, Y(1.5)]
              : crew && i % 2
                ? [sx + s * 10, Y(1.12), x + s * 4, Y(1.1)]
                : [sx + s * 7, Y(1.12), sx + s * (3 + r() * 5), Y(0.86)];
      limb(sx, sy, ex, ey, 8.5, 7, tint(s < 0 ? 0.95 : 0.6));
      limb(ex, ey, wx, wy, 6.5, 5, marshal || crew ? tint(s < 0 ? 0.88 : 0.54) : dark(skin, s < 0 ? 1 : 0.75));
      g.fillStyle = marshal || crew ? '#16181b' : skin;
      g.beginPath();
      g.arc(wx, wy, 5.6, 0, 7);
      g.fill();
    }
    head(x + (r() - 0.5) * 4, Y(1.635), 15.5, skin, crew ? (i === 10 ? 1 : 3) : marshal ? 1 : [0, 1, 2][Math.floor(r() * 3)]);
    if (photo) {
      g.fillStyle = '#101113';
      g.fillRect(x - 15, Y(1.68), 30, 17);
      g.fillStyle = i === 12 ? '#d9d6cc' : '#1c1d20';
      g.beginPath();
      g.arc(x, Y(1.61), i === 12 ? 12 : 9, 0, 7);
      g.fill();
      g.fillStyle = '#05070c';
      g.beginPath();
      g.arc(x, Y(1.61), i === 12 ? 9 : 6.5, 0, 7);
      g.fill();
    }
    g.restore();
  }
  const t = new T.CanvasTexture(c);
  crisp(t, 4);
  return t;
}
let folk = null;
const crowd = () => (folk ||= texture(people()));
const SHIRTS = [
    [0.58, 0.57, 0.54],
    [0.045, 0.05, 0.06],
    [0.05, 0.08, 0.22],
    [0.42, 0.04, 0.04],
    [0.52, 0.52, 0.5],
    [0.2, 0.21, 0.23],
    [0.12, 0.28, 0.44],
    [0.48, 0.36, 0.1],
    [0.1, 0.11, 0.13],
    [0.07, 0.17, 0.1],
    [0.3, 0.27, 0.22],
    [0.07, 0.07, 0.09]
  ],
  SEATS = [
    [0.03, 0.1, 0.38],
    [0.5, 0.04, 0.03],
    [0.38, 0.39, 0.4],
    [0.02, 0.22, 0.24]
  ];
const shirt = r =>
    by(
      floor(r.mul(11.99)),
      SHIRTS.map(q => vec3(...q))
    ),
  key = (t, r, s, seat) => {
    const m = max(min(t.r, t.b).sub(t.g), 0),
      c = max(min(t.g, t.b).sub(t.r), 0);
    return sq(max(t.rgb.sub(vec3(m, 0, m)).sub(vec3(0, c, c)), 0))
      .add(s.mul(m.mul(m).mul(0.6).add(m.mul(0.4))))
      .add(seat.mul(c))
      .toVar();
  };
/* rows of seats and who sits there. list: [x, y, z, turn, long, 1.12 or 1.8, 1, kind]: the feet are at y - .22 (at y for who stands); kind = 32 * a number of its own + how full (0 to 7 eighths) + 8 * colour of the seats (0 to 3)*/
export function rows(list, cover) {
  const face = new T.PlaneGeometry(1, 1).rotateY(Math.PI).translate(0.5, 0.5, 0),
    what = ({ k: k0, uv }) => {
      const k = floor(k0.add(0.5)).toVar(),
        row = floor(k.div(32)).toVar(),
        full = mod(k, 8).div(8).toVar(),
        tone = mod(floor(k.div(8)), 4).toVar(),
        stand = step(1.5, size.y).toVar(),
        wide = mix(0.56, 0.9, stand).toVar(),
        x = uv.x.oneMinus().mul(size.x).toVar(),
        q = x.div(wide).toVar(),
        i = floor(q).toVar(),
        f = q.sub(i).toVar(),
        r = chance(vec2(i, row)).toVar(),
        s = chance(vec2(i.add(0.37), row.add(3.1))).toVar(),
        here = step(r, full).toVar();
      const n = mix(
          select(here.greaterThan(0.5), floor(s.mul(13.99)), floor(s.mul(1.99)).add(14)),
          select(s.lessThan(0.72), floor(s.mul(6.9)), floor(s.sub(0.72).mul(10.6)).add(13)),
          stand
        ),
        f1 = mix(f, f.oneMinus(), step(0.5, fract(s.mul(17)))),
        l = max(
          log2(max(fwidth(x), 1e-5).div(wide).mul(128))
            .add(log2(max(fwidth(uv.y), 1e-5).mul(256)))
            .mul(0.5)
            .sub(0.3),
          0
        ).toVar();
      const t = crowd()
        .sample(vec2(n.add(f1.mul(0.97).add(0.015)).div(16), mix(uv.y.mul(0.5).add(0.5), uv.y.mul(0.5), stand)))
        .level(l)
        .toVar();
      t.a.mulAssign(mix(1, here, stand));
      /* the way up between the seats */ t.a.mulAssign(mix(smoothstep(1.0, 1.02, mod(x.add(7), 15)), 1, stand));
      return { t, r, s, row, tone, stand, l, x, blur: smoothstep(3.4, 5.6, l) };
    };
  return many(
    face,
    mat(
      ({ W, N, k, uv }) => {
        const { t, r, s, row, tone, blur, x } = what({ k, uv }),
          team = by(
            mod(floor(x.add(row.mul(0.6)).div(13)).add(floor(row.div(5)).mul(3)), 8),
            TEAMS.map(q => vec3(...q))
          ),
          own = mix(shirt(fract(s.mul(23.7))), team, step(0.76, fract(r.mul(31.3)))).toVar();
        /* in the rain many wear a cape */
        own.assign(
          mix(
            own,
            mix(
              vec3(0.42, 0.46, 0.5),
              by(floor(fract(r.mul(7.7)).mul(3.99)), [vec3(0.1, 0.24, 0.5), vec3(0.55, 0.5, 0.12), vec3(0.5, 0.52, 0.54), vec3(0.12, 0.34, 0.22)]),
              0.55
            ),
            Air.wet.mul(step(fract(s.mul(5.3)), 0.62))
          )
        );
        const al = key(
          vec4(t.rgb.div(max(t.a, 0.12)), 1),
          r,
          own,
          by(
            tone,
            SEATS.map(q => vec3(...q))
          )
        ).mul(s.mul(0.35).add(0.78));
        al.assign(mix(vec3(dot(al, vec3(0.3, 0.55, 0.15))), al, 0.8));
        return cover({ W, N }, { color: al, normal: normalize(vec3(0, 0.45, N.z)), open: uv.y.mul(0.55).add(0.38) });
      },
      {
        inst: 1,
        cut: q => {
          const { t, blur } = what(q);
          return t.a.lessThan(mix(0.5, 0.16, blur));
        }
      }
    ),
    list
  );
}
/* single ones, who turn towards whoever looks. list: [x, y, z, 0, .9, 1.8, 1, kind], see one() */
export const one = (x, y, z, what, n, tall = 1) => {
  const [a, l] = STANDS[what],
    h = tall * (0.94 + 0.1 * hash(n + 0.3));
  return [x, y, z, 0, 0.9 * h * (hash(n + 0.7) > 0.5 ? 1 : -1), 1.8 * h, 1, a + Math.floor(hash(n + 0.1) * l) + 16 * Math.floor(hash(n + 0.5) * 48)];
};
export function folks(list, cover) {
  const pic = ({ k: k0, uv }) => {
    const k = floor(k0.add(0.5)).toVar(),
      l = max(log2(max(max(fwidth(uv.x).mul(128), fwidth(uv.y).mul(256)), 1)).sub(0.4), 0);
    return [
      crowd()
        .sample(vec2(mod(k, 16).add(uv.x.mul(0.97).add(0.015)).div(16), uv.y.mul(0.5)))
        .level(l)
        .toVar(),
      floor(k.div(16)).toVar()
    ];
  };
  return many(
    new T.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    mat(
      ({ W, N, k, uv }) => {
        const [t, n] = pic({ k, uv }),
          r = fract(n.mul(0.381)),
          crew = step(6.5, mod(floor(k.add(0.5)), 16)).mul(step(mod(floor(k.add(0.5)), 16), 10.5)),
          al = key(
            vec4(t.rgb.div(max(t.a, 0.12)), 1),
            r,
            mix(
              shirt(fract(n.mul(0.618))),
              by(
                mod(n, 8),
                TEAMS.map(q => vec3(...q))
              ),
              crew
            ),
            vec3(0)
          );
        return cover({ W, N }, { color: al, normal: normalize(vec3(N.x.mul(0.6), 0.55, N.z.mul(0.6))), open: uv.y.mul(0.35).add(0.6) });
      },
      { inst: 1, tall: 1, side: T.DoubleSide, cut: q => pic(q)[0].a.lessThan(0.42) }
    ),
    list
  );
}
