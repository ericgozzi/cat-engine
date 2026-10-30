// A lamp: its light(s) and what glows with them (a shade, a bulb), as one thing. Power is the light's, as the editor
// has it (0 = off); the shade glows with it, in the lamp's colour.
import * as THREE from "three";

const ON = 2.5;   // a lamp that's off in the file: how bright on() makes it

export function makeLamp(clock, name, lights, glows) {
  const color = new THREE.Color(lights[0]?.color ?? "#FFD58A");
  let power = lights[0]?.intensity ?? 0, full = power > 0 ? power : ON;
  const ratio = lights.map((l) => (lights[0].intensity > 0 ? l.intensity / lights[0].intensity : 1));
  const glowColor = new THREE.Color();
  let shine = 0.9;   // how brightly the shade glows when it's fully on

  function show() {
    lights.forEach((l, i) => { l.intensity = power * ratio[i]; l.color.copy(color); });
    const glow = Math.min(1, power / full) * shine;
    for (const m of glows) { m.emissive.copy(glowColor.copy(color)); m.emissiveIntensity = glow; }
  }
  show();

  const lamp = {
    name,
    get power() { return power; },
    get color() { return "#" + color.getHexString(); },
    get isOn() { return power > 0; },
    /** Change it: { color: "#FF6FAE", power: 3, over: 1.5 } (over: seconds; 0 = at once); glow: how brightly the shade
     *  shines when it's on (0.9; a bare bulb: 2). → true when it's done */
    set({ color: c, power: p, glow, over = 0.6 } = {}) {
      if (glow != null) shine = Math.max(0, glow);
      const fromC = color.clone(), toC = c != null ? new THREE.Color(c) : color.clone();
      const fromP = power, toP = p != null ? Math.max(0, p) : power;
      if (toP > 0) full = Math.max(toP, 0.01);
      return clock.change(`lamp("${name}")`, over, (k) => {
        color.lerpColors(fromC, toC, k);
        power = fromP + (toP - fromP) * k;
        show();
      });
    },
    /** On, as bright as it was (or as bright as power says). */
    on({ power: p = full, over = 0.6 } = {}) { return lamp.set({ power: p, over }); },
    off({ over = 0.6 } = {}) { return lamp.set({ power: 0, over }); },
    toggle({ over = 0.6 } = {}) { return power > 0 ? lamp.off({ over }) : lamp.on({ over }); },
    /** the three.js lights, and the glowing materials */
    three: { lights, glows },
  };
  return lamp;
}
