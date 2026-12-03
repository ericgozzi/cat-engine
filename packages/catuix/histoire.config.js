// catUIX's stories (Histoire): npm run story:dev, then open the page it prints. Its moon / sun switch at the top is the
// theme: Graphite (dark, the default) and Storybook (light) — the same tokens, catUIX follows it (histoire.setup.js).
import { defineConfig } from "histoire";
import { HstVue } from "@histoire/plugin-vue";

// (Graphite's greys and its orange, for Histoire's own frame)
const gray = { 50: "#F4F4F5", 100: "#ECECEE", 200: "#D8D8DC", 300: "#A1A1A6", 400: "#7C7C82", 500: "#5A5A5F", 600: "#3D3D40", 700: "#2E2E31", 750: "#29292B", 800: "#252527", 850: "#1E1E20", 900: "#1B1B1D", 950: "#141415" };
const orange = { 50: "#FFF3ED", 100: "#FFE2D3", 200: "#FFC2A5", 300: "#FF9C6E", 400: "#FF7A45", 500: "#FF5B1F", 600: "#E64512", 700: "#BF3410", 800: "#982C14", 900: "#7A2714" };

export default defineConfig({
  plugins: [HstVue()],
  setupFile: "/histoire.setup.js",
  storyMatch: ["stories/**/*.story.vue"],
  outDir: ".histoire/dist",
  tree: {
    groups: [
      { id: "foundations", title: "Foundations" },
      { id: "controls", title: "Controls" },
      { id: "choices", title: "Choices" },
      { id: "pickers", title: "Pickers" },
      { id: "help", title: "Help & menus" },
    ],
  },
  theme: {
    title: "catUIX",
    description: "The Cat engine's controls: hardware keys, faders, knobs, an OKLCH colour picker.",
    defaultColorScheme: "dark",
    colors: { gray, primary: orange },
  },
  backgroundPresets: [
    { label: "Panel", color: "var(--panel)", contrastColor: "var(--ink)" },
    { label: "Ground", color: "var(--bg)", contrastColor: "var(--ink)" },
    { label: "Transparent", color: "transparent" },
  ],
  autoApplyContrastColor: true,
});
