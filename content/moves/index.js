// The animations, one file each (made in the editor: npm run editor → 🕺 Moves). Every character moves only with
// these: the name is what they do (act: "dance"); one that isn't here plays idle. New one: ＋ New animation in the
// editor (it adds it here). Guide: README.md

import idleMove from "./idle.json" with { type: "json" };
import walkMove from "./walk.json" with { type: "json" };
import runMove from "./run.json" with { type: "json" };
import cheerMove from "./cheer.json" with { type: "json" };
import danceMove from "./dance.json" with { type: "json" };
import waveMove from "./wave.json" with { type: "json" };
import sipMove from "./sip.json" with { type: "json" };
import toastMove from "./toast.json" with { type: "json" };
import eatMove from "./eat.json" with { type: "json" };
import dineMove from "./dine.json" with { type: "json" };
import typeMove from "./type.json" with { type: "json" };
import readMove from "./read.json" with { type: "json" };
import playMove from "./play.json" with { type: "json" };
import movieMove from "./movie.json" with { type: "json" };
import sleepMove from "./sleep.json" with { type: "json" };
import loungeMove from "./lounge.json" with { type: "json" };
import stirMove from "./stir.json" with { type: "json" };
import chopMove from "./chop.json" with { type: "json" };
import pourMove from "./pour.json" with { type: "json" };
import swingMove from "./swing.json" with { type: "json" };
import yogaMove from "./yoga.json" with { type: "json" };
import stretchMove from "./stretch.json" with { type: "json" };
import curlMove from "./curl.json" with { type: "json" };
import punchMove from "./punch.json" with { type: "json" };
import throwMove from "./throw.json" with { type: "json" };
import kickMove from "./kick.json" with { type: "json" };
import climbMove from "./climb.json" with { type: "json" };
import swimMove from "./swim.json" with { type: "json" };
import bikeMove from "./bike.json" with { type: "json" };
import bikeStopMove from "./bikeStop.json" with { type: "json" };
import presentMove from "./present.json" with { type: "json" };
import playgroundMove from "./playground.json" with { type: "json" };

export const MOVE_LIST = [
  idleMove,
  walkMove,
  runMove,
  cheerMove,
  danceMove,
  waveMove,
  sipMove,
  toastMove,
  eatMove,
  dineMove,
  typeMove,
  readMove,
  playMove,
  movieMove,
  sleepMove,
  loungeMove,
  stirMove,
  chopMove,
  pourMove,
  swingMove,
  yogaMove,
  stretchMove,
  curlMove,
  punchMove,
  throwMove,
  kickMove,
  climbMove,
  swimMove,
  bikeMove,
  bikeStopMove,
  presentMove,
  playgroundMove,
];
export const MOVES = Object.fromEntries(MOVE_LIST.map((m) => [m.id, m]));
