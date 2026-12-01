// The Vite catUIX's stories run on (Histoire reads it): Vue's single-file components.
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({ plugins: [vue()], resolve: { dedupe: ["vue", "@lucide/vue"] } });
