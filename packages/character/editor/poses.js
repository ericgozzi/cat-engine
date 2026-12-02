// How a character is shown while you dress them (the Characters plugin's frontend: the Character kind of file): the
// character workshop's poses, the one in use (kept per tab: its doc's tabState).
import { ref } from "vue";
export const POSES = {
  stand: { label: ":person: Standing", act: "idle" }, wave: { label: ":hand: Waving", act: "wave" }, walk: { label: ":footprints: Walking", walk: true },
  dance: { label: ":music: Dancing", act: "dance" }, read: { label: ":book-open: Reading (a chair)", act: "read", pose: "chair" },
  type: { label: ":laptop: At a laptop", act: "type", pose: "chair" }, movie: { label: ":popcorn: On the sofa", act: "movie", pose: "sofa" },
  sleep: { label: ":bed: Asleep", act: "sleep", pose: "bed" }, cook: { label: ":cooking-pot: Cooking", act: "stir" }, toast: { label: ":wine: A drink in hand", act: "toast" },
  run: { label: ":rabbit: Running", act: "run" }, stretch: { label: ":person-standing: Stretching", act: "stretch" }, yoga: { label: ":person-standing: Yoga", act: "yoga" },
};
export const pose = ref("stand");

/** A character as a scene for the editor's 3D view: them on a round of floor, in the pose in use. */
export function characterScene(c) {
  const { act = "idle", pose: p = "stand", walk = false, props = null } = POSES[pose.value] || POSES.stand;
  const local = { look: c.look || {}, at: [0, 0], turn: 0.35, act, pose: p, ...(props ? { props } : {}) };
  if (walk) local.steps = [{ go: [0.6, 0] }, { go: [0.6, 0.6] }, { go: [0, 0.6] }, { go: [0, 0] }];
  return { format: 1, id: c.id, ground: { shape: "disc", color: "#E9DFC9", size: [2.4, 2.4] }, locals: [local] };
}
