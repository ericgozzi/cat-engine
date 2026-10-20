// An animation being edited (🕺 Moves): what the animation view and the panels share. key: the picked key (its number
// in the file's keys, by time), t: the playhead (seconds), playing, speed (¼, ½, 1), animal: who shows it.
// live.work: an unsaved version (a slider being dragged) the view plays instead of the file's, until it's let go.
import { reactive } from "vue";

export const M = reactive({ key: null, t: 0, playing: true, speed: 1, animal: "cat" });
export const live = { work: null };
/** How long one round of each code animation lasts (from its sines and cycles): "make it editable" samples that long. */
export const CODE_LOOPS = { eat: 4.55, dine: 8.33, type: 20, read: 15.7, movie: 5.56, stir: 1.57, chop: 0.7, sleep: 48.3, yoga: 16.67, swim: 6.28, bike: 0.9,
  run: 0.57, walk: 0.9, curl: 2.51, bikeStop: 10.47, punch: 0.79, throw: 1.43, play: 11.1, climb: 2.09, kick: 1.57, dance: 2.51, wave: 12.57,
  present: 8.98, pour: 5.24, stretch: 6.67, swing: 3.49, sip: 6.67, toast: 6.67, lounge: 2, idle: 20.94 };
