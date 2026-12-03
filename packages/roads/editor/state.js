// The roads' frontend's own state: what the road tool draws next (its hint picks it; done uses it).
import { ref } from "vue";
import { ROAD_KINDS, roadKind } from "../index.js";   // (its own engine part: the kinds, once)

export const KINDS = ROAD_KINDS;
export const kindOf = roadKind;
export const drawing = ref("walkway");
export const OPTS = Object.entries(KINDS).map(([id, k]) => ({ id, icon: k.icon, label: k.label }));
