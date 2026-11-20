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
import "@engine/fonts/emoji.css";
import "./style.css";
import { installScrub } from "./scrub.js";
import { register } from "@engine/registry.js";

// (a picture part's src, a material's pictures, an HDRI: from the project's folder, which Vite serves at /@fs/…)
register({ root: `/@fs/${__ENGINE_PROJECT__.replace(/^\/+/, "")}/` });

installScrub();   // (number fields: drag to change them)
// (an icon and a label with its icon: everywhere, no import needed)
createApp(App).component("Icon", Icon).component("Label", Label).component("Badge", Badge).component("Fader", Fader).component("Knob", Knob).mount("#app");
