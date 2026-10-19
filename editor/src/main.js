// The scene editor (engine/editor/, npm run editor). The project's setup first (its own content, its cast), then the app.
import "@setup";
import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";

createApp(App).mount("#app");
