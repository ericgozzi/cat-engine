// The 3D view (viewport.js's API), for the panels that need it beyond the store: the timeline asks it what time it is
// while :play: plays, where the camera is (a camera key), what a thing's setting is now (a thing's key). Viewport.vue sets it.
// menu({ x, y }): the right-click menu there; add(): Shift A's (App.vue sets them).
export const view = { vp: null, menu: null, add: null };
