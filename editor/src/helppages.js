// The app's help pages: a topic in a few short sections (HelpPage.vue shows the one open; a Help "?" opens it, page="…").
// Each section: { h: its heading, p: [paragraphs], show?: a picture HelpPage draws ("rainbows", "mountain", "albedo") }.
import { reactive } from "vue";

export const help = reactive({ page: null });
export const openHelpPage = (id) => { help.page = PAGES[id] ? id : null; };
export const closeHelpPage = () => { help.page = null; };

export const PAGES = {
  color: {
    title: "Colour, the short way",
    icon: "palette",
    sections: [
      { h: "A colour on a screen", p: [
        "A screen makes every colour from red, green and blue light. A file keeps them as #RRGGBB: three numbers from 00 to FF. Those numbers aren't light as it is: they're spaced for the eye (sRGB, \"gamma\"), so twice the number isn't twice the light.",
        "The 3D view works in light as it is (linear): it adds the sun, the sky and the lamps, then turns the result back into what a screen can show.",
      ] },
      { h: "Why OKLCH", show: "rainbows", p: [
        "The usual colour wheels (HSV, HSL) are made of the screen's numbers, not of what the eye sees: at the same \"brightness\" a yellow looks far lighter than a blue. Gradients go muddy, harmonies look off.",
        "OKLCH is made for the eye. L is how light it looks (0 black … 1 white), C how vivid (0 grey), H the hue round a circle (0 pink-red, 90 yellow, 145 green, 265 blue). Equal steps look equal: change H and the lightness stays.",
      ] },
      { h: "The mountain: what a screen can show", show: "mountain", p: [
        "Not every L, C, H can be shown. The colours a screen can make form a lumpy shape: yellow reaches high and wide (light, vivid), blue low and deep (dark, vivid). Past its edge a colour is \"out of gamut\": the picker brings it back, keeping its lightness and hue.",
        "Newer screens (Display P3) have a bigger mountain. Files keep sRGB, the one every screen has.",
      ] },
      { h: "In the light", p: [
        "The same paint looks different in the sun, in the shade, at night, under a warm lamp: the view multiplies it by the light, then tone-maps it (ACES or AgX) so bright light doesn't burn to white. The Light tab shows a colour that way before you use it.",
      ] },
      { h: "Real materials", show: "albedo", p: [
        "A real surface sends back only part of the light: charcoal about 4 %, fresh snow about 90 %, most paints and woods in between. A pure white (#FFFFFF, 100 %) glows like nothing real does; a pure black swallows the light. The picker says where a colour stands.",
      ] },
      { h: "Colours that go together", p: [
        "Harmonies are angles on the hue circle at the same lightness: the complement opposite (180°), a split (150° and 210°), a triad (every 120°), analogous neighbours (±30°), tints (the same hue lighter and darker). In OKLCH they look balanced, because their lightness really is the same.",
        "Two colours that look too alike (the Palette tab joins them) blur together; text or a door needs a clear lightness difference from what's behind it.",
      ] },
      { h: "The picker's tabs", p: [
        "Mountain: the screen's colours in 3D; spin it, the wheel moves the slice, pick on the slice. Planet: a globe of hues; drag to turn it, click to pick, the fader digs towards grey. Light: the colour in four lights, and how much light it reflects. Palette: the scene's colours by how they look; near-twins joined. Harmony: colours that go with it, a click to use one.",
        "Under every tab: L, C and H on knobs, the hex, and the eyedropper: pick any colour on the screen, the 3D view too.",
      ] },
    ],
  },
};
