/* A menu of pictures lies over the lower part of the 3D picture. Once something has been chosen in it and it is left alone, it draws itself in to a thin slip with the name of what is in use: a touch on the name opens it again, the arrows go on to the next one or back, with the whole picture in view. After a while without a touch the slip goes too. */
import { on } from '../../state.js';
import { icon, make } from './dom.js';
import { place, show } from './menus.js';

const REST = 1300, STAY = 6000, TURN = 160;      // ms: from the last touch to the slip, how long the slip stays, how long one takes to give way to the other
/* menu: the element. now(): the name of what is in use. go(±1): the next one, or the one before */
export function fold(menu, now, go) {
  let wait = 0, small = false; const slip = make('div', 'slip'), [back, name, next] = [make('button', '', icon('chev', 'left')), make('button', '', '<span></span>'), make('button', '', icon('chev', 'right'))]; back.setAttribute('aria-label', '上一個'); next.setAttribute('aria-label', '下一個'); slip.append(back, name, next); menu.append(slip);
  const later = (f, ms) => { clearTimeout(wait); wait = setTimeout(f, ms); }, paint = () => { name.firstChild.textContent = now(); name.setAttribute('aria-label', `${now()}，展開選單`); }, close = () => show();
  function turn(to) { if (small === to) return; small = to; const inside = menu.contains(document.activeElement); menu.classList.add('turning'); setTimeout(() => { menu.classList.toggle('small', small); menu.classList.remove('turning'); if (!menu.hidden) { place(); if (inside) (small ? name : menu.querySelector('[aria-pressed=true]'))?.focus({ preventScroll: true }); } }, TURN); if (small) { paint(); later(close, STAY); } }
  back.onclick = () => { go(-1); paint(); later(close, STAY); }; next.onclick = () => { go(1); paint(); later(close, STAY); }; name.onclick = () => { clearTimeout(wait); turn(false); };
  /* only a choice sets it going; whoever is still looking around holds it up */
  let chosen = false; const busy = () => { if (chosen && !small) later(() => turn(true), REST); };
  menu.addEventListener('click', e => { if (!slip.contains(e.target) && e.target.closest('button')) { chosen = true; busy(); } }); for (const e of ['pointerdown', 'pointermove', 'keydown']) menu.addEventListener(e, busy); menu.addEventListener('scroll', busy, true);
  on('menu', () => { clearTimeout(wait); chosen = small = false; menu.classList.remove('small', 'turning'); });
}
