// What catUIX asks of the app it's in: nothing it must answer. configure() once (or app.use(CatUIX, { … })) to say:
//   dragStart(), dragEnd(): a control (a fader, a knob, a number field) is being dragged, and let go: an app with undo
//     makes the whole drag one step (the Cat engine's editor does);
//   openPage(id): a Help's "More about it" opens a help page of the app's (no hook: the button isn't there);
//   colors: the colour picker's suggestions: palette() → [{ hex, n }] (the colours of what's being edited, n: how often),
//     light() → { sun: { color, power }, sky: { color, power }, lamp } (the light its Light tab shows a colour in).
// Each is read when it's needed, so a hook that reads reactive state keeps the controls up to date.
const noop = () => {};
export const hooks = {
  dragStart: noop,
  dragEnd: noop,
  openPage: null,
  colors: { palette: () => [], light: () => null },
};

/** Set some of the hooks (the others stay as they are). */
export function configure(options = {}) {
  for (const k of ["dragStart", "dragEnd", "openPage"]) if (k in options) hooks[k] = options[k] || (k === "openPage" ? null : noop);
  if (options.colors) hooks.colors = { ...hooks.colors, ...options.colors };
  return hooks;
}
