// The scene editor (engine/editor/, npm run editor). The project's setup first (its cast, …) and its own content, then the app.
import "@setup";
import "@project";
import { createApp } from "vue";
import { CatUIX, sceneColors } from "catuix";
import App from "./App.vue";
import Badge from "./components/Badge.vue";
import BadgeField from "./components/BadgeField.vue";
import MaterialPick from "./components/MaterialPick.vue";
import { installDesktopFrame } from "./desktop.js";
import { state, scrub } from "./store.js";
import { openHelpPage } from "./helppages.js";
import "@engine/fonts/emoji.css";
import "catuix/styles.css";
import "./style.css";
import { register } from "@engine/registry.js";
import { lightingOf } from "@engine/scene/lighting.js";
import { EDITOR } from "@cat-engine/editor-api";
import { editorApi } from "./plugins.js";   // (the plugins' frontends: found and registered, docs/plugins.md)

// (a picture part's src, a material's pictures, an HDRI: from the project's folder, which Vite serves at /@fs/…)
register({ root: `/@fs/${__ENGINE_PROJECT__.replace(/^\/+/, "")}/` });

// catUIX (packages/catuix): every control, everywhere, no import needed; number fields drag to change; every colour
// field opens its picker. What it asks of the editor: a drag is one undo step (scrub), "?" opens a help page, the colour
// picker suggests the scene's colours and shows a colour in the scene's light.
const catuix = {
  dragStart: () => { scrub.on = true; scrub.stepped = false; },
  dragEnd: () => { scrub.on = false; scrub.stepped = false; },
  openPage: openHelpPage,
  colors: {
    palette: () => (state.version, sceneColors(state.scene)),
    light: () => { if (!state.scene) return null; const L = lightingOf(state.scene); return { sun: L.sun, sky: L.sky, lamp: state.scene.look?.lamps?.color || null }; },
  },
};
createApp(App).use(CatUIX, catuix).component("Badge", Badge).component("BadgeField", BadgeField).component("MaterialPick", MaterialPick)   /* (the editor's own a plugin can use too) */.provide(EDITOR, editorApi).mount("#app");
installDesktopFrame();   // (in the desktop app: the top bar is the window's: desktop.js)
