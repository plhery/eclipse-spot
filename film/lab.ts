import { Around } from '../src/around';
import { ECLIPSES } from '../src/eclipse';
import { loadGround } from '../src/ground';
import { dayAt, Hills, judge } from '../src/judge';
import { drawSky } from '../src/view';
import type { Scene } from '../src/scene';

export async function scene(lat: number, lon: number, date = '2027-08-02', old = false): Promise<Scene> {
  const eclipse = ECLIPSES.find((e) => e.date === date)!;
  const day = dayAt(eclipse, lat, lon);
  const around = new Around(lat, lon, () => {});
  const { x, y } = around.metres(lat, lon);
  around.follow(x, y, day.local.azimuth);
  const ground = await loadGround(lat, lon);
  for (
    let i = 0;
    around.version < 10 && i < (around.known(x, y, day.local.azimuth, 320) === 'yes' ? 30 : 200);
    i++
  )
    await new Promise((r) => setTimeout(r, 100));
  const hills = new Hills(ground);
  hills.from(lat, lon);
  return { around, hills, day, x, y, zoom: 3, up: 0, when: day.local.max, busy: false, old, ready: true };
}
Object.assign(window, {
  scene,
  sky: drawSky,
  async shot(lat: number, lon: number, w: number, h: number, when = 0, date?: string, old = false) {
    const s = await scene(lat, lon, date, old);
    s.when += when * 1000;
    const c = document.body.appendChild(document.createElement('canvas'));
    c.style.cssText = `width:${w}px;height:${h}px`;
    drawSky(c, s);
    const { local } = s.day;
    const skyline = Math.max(...Array.from({ length: 60 }, (_, i) => s.hills!.angle(local.azimuth - 30 + i)));
    return {
      dark: local.dark,
      alt: local.altitude,
      az: local.azimuth,
      hills: skyline,
      sight: judge(s.around, s.hills, s.day, s.x, s.y).sight,
    };
  },
  clear: () => document.body.replaceChildren(),
});
document.title = 'ready';
