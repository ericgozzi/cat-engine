// @cat-engine/editor-api: what a plugin's frontend (its .vue components, its buttons' run) may use of the Cat engine's
// editor (docs/plugins.md, "The editor's side"). The only thing of the editor a plugin imports: never the editor's own
// files. In a component: const ed = useEditor(); a button's run(ed) gets the same.
//
//   ed.doc, ed.file          the kind of file in front ("scene", "asset", "character"…), its path
//   ed.scene                 the file's data (read it; change it only through ed.change)
//   ed.change(what, fn)      an edit: fn(scene) changes it, one undo step, saved; what: how the undo says it
//   ed.picked, ed.select(s)  what's picked ([{ kind, … }]); pick something (null: nothing)
//   ed.playhead              the timeline's moment (seconds): read and set
//   ed.status(text, ok)      a word in the status line
//   ed.view                  the 3D view (snapshot(), …), or null
//   ed.open(file)            open a file in a tab
import { inject } from "vue";

export const EDITOR = Symbol.for("cat-engine.editor");

/** The editor, in a plugin's component (setup). */
export function useEditor() {
  const ed = inject(EDITOR, null);
  if (!ed) throw new Error("useEditor(): not inside the Cat engine's editor");
  return ed;
}
