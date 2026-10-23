// An animation being edited (🕺 Moves): what the animation view and the panels share. key: the picked key (its number
// in the file's keys, by time), joint: the picked bone ("shoulder"…), t: the playhead (seconds), playing, speed (¼, ½,
// 1), animal: who shows it.
// live.work: an unsaved version (a slider being dragged) the view plays instead of the file's, until it's let go.
import { reactive } from "vue";

export const M = reactive({ key: null, joint: null, t: 0, playing: true, speed: 1, animal: "cat" });
export const live = { work: null };
