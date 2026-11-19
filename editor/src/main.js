// The scene editor (engine/editor/, npm run editor). The project's setup first (its cast, …) and its own content, then the app.
import "@setup";
import "@project";
import { createApp } from "vue";
import App from "./App.vue";
import Icon from "./components/Icon.vue";
import Label from "./components/Label.vue";
import "@engine/fonts/emoji.css";
import "./style.css";

// (an icon and a label with its icon: everywhere, no import needed)
createApp(App).component("Icon", Icon).component("Label", Label).mount("#app");
