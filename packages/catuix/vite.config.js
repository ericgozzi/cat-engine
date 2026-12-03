// The Vite catUIX's stories run on (Histoire reads it) and its tests (Vitest, in happy-dom): Vue's single-file components.
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: { dedupe: ["vue", "@lucide/vue"] },
  test: { environment: "happy-dom", include: ["test/**/*.test.js"], setupFiles: ["test/setup.js"] },
});
