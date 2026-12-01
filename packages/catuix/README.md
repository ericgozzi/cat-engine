# catUIX

The Cat engine's controls as a design system of their own, for Vue 3: hardware keys that press in, faders, knobs,
encoders, a rotary mode dial, switches, swatches, a move-and-turn pad, an OKLCH colour picker, help in speech bubbles and
a command menu you type in. Two themes on one set of tokens: **Graphite** (dark: a graphite device, black OLED screens,
orange for what's active) and **Storybook** (light: cream, white, navy). Icons are [Lucide](https://lucide.dev)'s.

Nothing in it knows about the engine; the editor is just its first user.

## Use it

```js
import { createApp } from "vue";
import { CatUIX } from "catuix";
import "catuix/styles.css";

createApp(App).use(CatUIX, {
  dragStart() {},          // a control is being dragged (an app with undo: start one step)…
  dragEnd() {},            // …and let go
  openPage(id) {},         // a Help's "More about it": open the app's help page id (leave out: no button)
  colors: {
    palette: () => [],     // the colour picker's suggestions: [{ hex, n }]
    light: () => null,     // its Light tab in your scene's light: { sun: { color, power }, sky: { color, power }, lamp }
  },
}).mount("#app");
```

Every component is then registered (`<Fader>`, `<Seg>`…; `prefix: "Cx"` → `<CxFader>`), number fields drag to change
(`scrub: false` to keep them plain), and every `<input type="color">` opens catUIX's picker (`colorPicker: false`; mount
`<ColorPicker />` once in the app). The theme is the page's: `<html data-theme="dark">` is Graphite, anything else
Storybook. Or take one at a time: `import { Fader, configure } from "catuix"`.

| | |
|---|---|
| `Fader`, `Range` | a fader (looks: rail, slot, screen; standing up, with a meter); two caps on one groove |
| `RingKnob`, `Knob`, `Encoder` | how much (a lit ring); a turn in degrees; an endless count |
| `Seg`, `Rotary`, `Toggle`, `Swatches` | keys in a row; a mode dial; a switch; colours at a click |
| `Nudge` | move and turn something by steps, seen from above |
| `ColorPicker` | OKLCH: mountain, planet, light, palette, harmony |
| `Help`, `Palette` | a "?" with a bubble or a popover; a menu to type in |
| `CurveGraph` | a timeline's graph: tracks of keys `[t, v, ease]` as curves, keys and bezier handles to drag (`ease.js`: the eases, `CURVE_COLORS`) |
| `Icon`, `Label` | a Lucide icon by name; a label with `:name:` icons in it |
| `catuix/styles.css` | the tokens (`tokens.css`) and plain elements: `.btn` (`.on`: pressed in), fields, sliders, `.ptabs`, `.dropmenu`, `kbd` |

Every control says what it's at with `change`: now and then while dragged (at most every 80 ms) and when let go.

## Develop it

```sh
cd packages/catuix
npm install          # its own: Histoire, Vite, Vue
npm run story:dev    # the stories, at the address it prints
npm run story:build  # a static site of them, in .histoire/dist
npm test             # its tests (Vitest, in happy-dom): the colour maths, the controls' keys, clicks and drags,
                     # number fields that drag, and that both themes set every token the controls read
```

Histoire's moon / sun switch is the theme. Each story has its docs (the *Docs* tab) and its props to play with.

The rules it keeps: a key that's **on is pressed in** (sunk, its label lit), never a grey cap; the light cap is only for
what you drag; explanations live in `Help` (a bubble, a popover, a page), not in paragraphs under the controls.

The npm name `catuix` is taken by someone else's package: before publishing, it needs a scope (`@…/catuix`) or another name.
