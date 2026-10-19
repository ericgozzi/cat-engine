// The animations made in the animation workshop (npm run dev → 🕺 Moves), one file each. An animation here wins over
// the code one of the same name (engine/characters/character.js, codePose), so "dance" here changes how everyone dances.
// New one: ＋ New animation in the workshop (it adds it here). Guide: README.md

import cheerMove from "./cheer.json" with { type: "json" };
import tryOutMove from "./tryOut.json" with { type: "json" };
import danceMove from "./dance.json" with { type: "json" };
import idleMove from "./idle.json" with { type: "json" };
import eatMove from "./eat.json" with { type: "json" };

export const MOVE_LIST = [
  cheerMove,
  tryOutMove,
  danceMove,
  idleMove,
  eatMove,
];
export const MOVES = Object.fromEntries(MOVE_LIST.map((m) => [m.id, m]));
