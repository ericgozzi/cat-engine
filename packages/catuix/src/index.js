// catUIX: the Cat engine's controls, a design system of their own (Vue 3): hardware keys, faders, knobs, encoders, a
// rotary selector, switches, swatches, an OKLCH colour picker, help in speech bubbles, a command menu; Lucide icons;
// two themes (Graphite, Storybook) on the same tokens. Nothing in it knows about the engine: what it asks of an app is
// in hooks.js (configure). Stories: npm run story:dev (Histoire).
//
//   import { CatUIX } from "catuix";
//   import "catuix/styles.css";
//   createApp(App).use(CatUIX, { dragStart, dragEnd, openPage, colors }).mount("#app");
//
// or take one: import { Fader } from "catuix".
import Icon from "./components/Icon.vue";
import Label from "./components/Label.vue";
import Fader from "./components/Fader.vue";
import Range from "./components/Range.vue";
import Knob from "./components/Knob.vue";
import RingKnob from "./components/RingKnob.vue";
import Encoder from "./components/Encoder.vue";
import Rotary from "./components/Rotary.vue";
import Seg from "./components/Seg.vue";
import Toggle from "./components/Toggle.vue";
import Swatches from "./components/Swatches.vue";
import Nudge from "./components/Nudge.vue";
import Help from "./components/Help.vue";
import Palette from "./components/Palette.vue";
import ColorPicker from "./components/ColorPicker.vue";
import CurveGraph from "./components/CurveGraph.vue";
import { configure } from "./hooks.js";
import { installScrub } from "./scrub.js";
import { installColorPicker } from "./colorpick.js";

export { Icon, Label, Fader, Range, Knob, RingKnob, Encoder, Rotary, Seg, Toggle, Swatches, Nudge, Help, Palette, ColorPicker, CurveGraph };
export { hooks, configure } from "./hooks.js";
export { sender, drag, decimalsOf, arrow } from "./drag.js";
export { installScrub } from "./scrub.js";
export { picker, openPicker, closePicker, setPicked, installColorPicker } from "./colorpick.js";
export * from "./icons.js";
export * from "./color.js";
export { EASES, BEZIER_OF, cubicBezier, eased, isBezier, toBezier, CURVE_COLORS } from "./ease.js";

/** Every component, by its name (CatUIX registers them all; prefix: "Cx" → CxFader…). */
export const COMPONENTS = { Icon, Label, Fader, Range, Knob, RingKnob, Encoder, Rotary, Seg, Toggle, Swatches, Nudge, Help, Palette, ColorPicker, CurveGraph };

/**
 * The Vue plugin: app.use(CatUIX, options). options: the hooks (configure's: dragStart, dragEnd, openPage, colors);
 * prefix: before each component's name ("" by default: <Fader>); scrub: number fields drag to change (default true);
 * colorPicker: every <input type="color"> opens catUIX's picker (default true; mount <ColorPicker /> once in the app).
 */
export const CatUIX = {
  install(app, { prefix = "", scrub = true, colorPicker = true, ...hookOptions } = {}) {
    configure(hookOptions);
    for (const [name, c] of Object.entries(COMPONENTS)) app.component(prefix + name, c);
    if (typeof window !== "undefined") {
      if (scrub) installScrub(window);
      if (colorPicker) installColorPicker();
    }
  },
};
export default CatUIX;
