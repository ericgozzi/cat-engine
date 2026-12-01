// The scene editor (engine/editor/, npm run editor). The project's setup first (its cast, …) and its own content, then the app.
import "@setup";
import "@project";
import { createApp } from "vue";
import App from "./App.vue";
import Icon from "./components/Icon.vue";
import Label from "./components/Label.vue";
import Badge from "./components/Badge.vue";
import Fader from "./components/Fader.vue";
import Knob from "./components/Knob.vue";
import RingKnob from "./components/RingKnob.vue";
import Range from "./components/Range.vue";
import Encoder from "./components/Encoder.vue";
import Seg from "./components/Seg.vue";
import Toggle from "./components/Toggle.vue";
import Swatches from "./components/Swatches.vue";
import Help from "./components/Help.vue";
import Rotary from "./components/Rotary.vue";
import { installColorPicker } from "./colorpick.js";
import { installDesktopFrame } from "./desktop.js";
import "@engine/fonts/emoji.css";
import "./style.css";
import { installScrub } from "./scrub.js";
import { register } from "@engine/registry.js";

// (a picture part's src, a material's pictures, an HDRI: from the project's folder, which Vite serves at /@fs/…)
register({ root: `/@fs/${__ENGINE_PROJECT__.replace(/^\/+/, "")}/` });

installScrub();   // (number fields: drag to change them)
// (an icon and a label with its icon: everywhere, no import needed)
createApp(App).component("Icon", Icon).component("Label", Label).component("Badge", Badge).component("Fader", Fader).component("Knob", Knob).component("RingKnob", RingKnob).component("Range", Range).component("Encoder", Encoder).component("Seg", Seg).component("Toggle", Toggle).component("Swatches", Swatches).component("Help", Help).component("Rotary", Rotary).mount("#app");
installColorPicker();   // (every colour field opens the colour picker: colorpick.js)
installDesktopFrame();   // (in the desktop app: the top bar is the window's: desktop.js)
