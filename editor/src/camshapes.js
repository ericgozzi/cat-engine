// The screens a camera is seen on, in the view through it (Viewport.vue masks what's outside, viewport.js fits the lens)
// and on its own screen (CameraScope.vue). A lens is set from top to bottom, so a tall screen sees less to the sides.
// aspect: width / height (null: the view's own shape).
export const CAM_SHAPES = [
  { id: "view", icon: "maximize", label: "View", tip: "All of the view, whatever its shape", aspect: null },
  { id: "phone", icon: "smartphone", label: "Phone", tip: "A phone held upright (9:16)", aspect: 9 / 16 },
  { id: "tablet", icon: "tablet", label: "Tablet", tip: "A tablet held upright (3:4)", aspect: 3 / 4 },
  { id: "wide", icon: "monitor", label: "Wide", tip: "A computer, a phone on its side (16:9)", aspect: 16 / 9 },
];
const KEY = "editor-cam-shape";
export const shapeOf = (id) => CAM_SHAPES.find((s) => s.id === id) || CAM_SHAPES[0];
export const savedShape = () => { try { return shapeOf(localStorage.getItem(KEY)).id; } catch { return "view"; } };
export const keepShape = (id) => { try { localStorage.setItem(KEY, id); } catch {} };
