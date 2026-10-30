// The scene editor (engine/editor/, npm run editor). The project's setup first (its cast, …) and its own content, then the app.
import "@setup";
import "@project";
import { createApp } from "vue";
import App from "./App.vue";
import "@engine/fonts/emoji.css";
import "./style.css";

createApp(App).mount("#app");
