// The fences' frontend's own state: what the fence tool draws next (its hint picks it; done uses it).
import { ref } from "vue";
import { FENCE_KINDS, fenceKind } from "../index.js";   // (its own engine part: the kinds, once)

export const KINDS = FENCE_KINDS;
export const kindOf = fenceKind;
export const drawing = ref("railing");
/** A fence's length (m), and how far along it a point is. */
export const lengthOf = (P = []) => { let n = 0; for (let k = 1; k < P.length; k++) n += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return n; };
export const alongTo = (P, k) => lengthOf(P.slice(0, k + 1));
