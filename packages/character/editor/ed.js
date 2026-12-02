// The editor's api for the Characters frontend's modules that aren't components (moves.js, actions.js): handed over when
// the editor registers the plugin (its setup). Components use useEditor() (@cat-engine/editor-api), the same api.
export let ed = null;
export function setEditor(x) { ed = x; }
