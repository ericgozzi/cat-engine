// Every story's page: catUIX's styles, its components (as an app gets them: app.use(CatUIX)), and the theme following
// Histoire's moon / sun switch (Graphite dark, Storybook light: <html data-theme>). The hooks get stand-ins: a drag shows
// in the console, the colour picker suggests a few colours and a warm sun.
import { defineSetupVue3 } from "@histoire/plugin-vue";
import { onHistoireDarkChange } from "@histoire/shared";
import { CatUIX } from "./src/index.js";
import "./src/styles/index.css";
import "./stories/stories.css";

const PALETTE = ["#C8B8A0", "#24459A", "#FF5B1F", "#2E7D4F", "#F0BE1E", "#5B8FD6", "#E9DFC9", "#3A3226"].map((hex, i) => ({ hex, n: 8 - i }));
const LIGHT = { sun: { color: "#FFF1DC", power: 2.2 }, sky: { color: "#FFFFFF", power: 1.2 }, lamp: "#FFB070" };

export const setupVue3 = defineSetupVue3(({ app }) => {
  app.use(CatUIX, {
    dragStart: () => console.debug("catUIX: a drag starts"),
    dragEnd: () => console.debug("catUIX: … and ends"),
    colors: { palette: () => PALETTE, light: () => LIGHT },
  });
});

document.documentElement.dataset.theme = "dark";
onHistoireDarkChange((dark) => { document.documentElement.dataset.theme = dark ? "dark" : "light"; });
