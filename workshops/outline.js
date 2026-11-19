// The outline editor (asset workshop → a turned or cut-out mesh → :pencil: Edit shape): draw the outline the mesh is made
// from, with the mouse. Drag a point; click the line to add one there; double-click a point: corner :arrow-left-right: round (with
// "Smooth curve"); right-click a point: delete it. Snaps to the grid (Shift: free). Numbers in metres.
//   turned (lathe): [radius, height] points from the bottom up, spun round the dashed line (the middle)
//   cut-out (extrude): [x, y] points all the way round, seen from the front
import { outlinePoints } from "../core/mesh.js";

/**
 * createOutline(canvas, { points, closed, axis, curve, onChange(points, done) }) → { set(points, curve) }
 * axis: a turned one (the middle line, radius ≥ 0). onChange: while dragging (done = false) and when let go (true).
 */
export function createOutline(canvas, { points, closed = false, axis = false, curve = false, onChange }) {
  let pts = points.map((p) => [...p]), round = curve, view = null, drag = null, hover = null;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = () => canvas.clientWidth, H = () => canvas.clientHeight;

  // what's shown: the outline's box (and its mirror image, for a turned one), with some room around it
  function fit() {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (axis) xs.push(0, ...xs.map((x) => -x));
    let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const span = Math.max(x1 - x0, y1 - y0, 0.02) * 0.65;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const s = Math.min(W(), H()) / (2 * span);
    view = { s, ox: W() / 2 - cx * s, oy: H() / 2 + cy * s };
    let step = 0.001;
    for (const k of [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]) if (k * s >= 14) { step = k; break; }
    view.step = step;
  }
  const toPx = ([x, y]) => [view.ox + x * view.s, view.oy - y * view.s];
  const fromPx = (px, py) => [(px - view.ox) / view.s, (view.oy - py) / view.s];

  function draw() {
    canvas.width = W() * dpr; canvas.height = H() * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W(), H());
    // the grid (a stronger line every 5)
    const { s, step } = view, [gx0, gy1] = fromPx(0, 0), [gx1, gy0] = fromPx(W(), H());
    for (let k = Math.floor(gx0 / step); k <= gx1 / step; k++) line([[k * step, gy0], [k * step, gy1]], k % 5 ? "#F1E8D8" : "#E3D6BE");
    for (let k = Math.floor(gy0 / step); k <= gy1 / step; k++) line([[gx0, k * step], [gx1, k * step]], k % 5 ? "#F1E8D8" : "#E3D6BE");
    if (axis) { ctx.setLineDash([5, 4]); line([[0, gy0], [0, gy1]], "#24459A"); ctx.setLineDash([]); }
    else { line([[0, gy0], [0, gy1]], "#C9BCA4"); line([[gx0, 0], [gx1, 0]], "#C9BCA4"); }
    // the shape: filled (a turned one: both sides, the way it'll look)
    const path = outlinePoints(pts, { closed, curve: round });
    ctx.fillStyle = "rgba(232, 185, 49, .22)";
    if (axis) {
      const both = [...path, ...path.map(([x, y]) => [-x, y]).reverse()];
      poly(both); ctx.fill();
      ctx.globalAlpha = 0.35; poly(path.map(([x, y]) => [-x, y])); ctx.strokeStyle = "#5B6070"; ctx.stroke(); ctx.globalAlpha = 1;
    } else { poly(path); ctx.closePath(); ctx.fill(); }
    poly(path); if (closed) ctx.closePath();
    ctx.strokeStyle = "#1F2433"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
    // the points: round ones are dots, corners squares
    pts.forEach((p, i) => {
      const [x, y] = toPx(p), on = drag?.i === i || hover === i, corner = round && p[2] === 1;
      ctx.fillStyle = on ? "#E8B931" : "#FFFFFF"; ctx.strokeStyle = "#1F2433"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (corner) ctx.rect(x - 5, y - 5, 10, 10); else ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    });
    ctx.fillStyle = "#5B6070"; ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(`grid ${step >= 0.01 ? `${Math.round(step * 100)} cm` : `${Math.round(step * 1000)} mm`}`, 6, H() - 6);
    const p = pts[drag?.i ?? hover];
    if (p) ctx.fillText(`${axis ? "radius" : "x"} ${(p[0] * 100).toFixed(1)} cm · ${axis ? "height" : "y"} ${(p[1] * 100).toFixed(1)} cm`, 6, 14);
  }
  function line(list, color) { poly(list); ctx.strokeStyle = color; ctx.stroke(); }
  function poly(list) { ctx.beginPath(); list.forEach((p, i) => { const [x, y] = toPx(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); }

  // what's under the mouse: a point, or a place on the line between two
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function pointAt(px, py) {
    let best = null, bd = 9;
    pts.forEach((p, i) => { const [x, y] = toPx(p), d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  function segmentAt(px, py) {
    let best = null, bd = 8;
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = toPx(pts[i]), [bx, by] = toPx(pts[(i + 1) % pts.length]);
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2)) : 0;
      const d = Math.hypot(ax + t * (bx - ax) - px, ay + t * (by - ay) - py);
      if (d < bd) { bd = d; best = i + 1; }
    }
    return best;
  }
  const snap = (v, free) => (free ? Math.round(v * 1e4) / 1e4 : Math.round(v / (view.step / 2)) * (view.step / 2));
  const place = (p, x, y, free) => { p[0] = snap(axis ? Math.max(0, x) : x, free); p[1] = snap(y, free); };

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    const [px, py] = at(e), i = pointAt(px, py);
    if (e.button === 2) {   // delete a point
      if (i !== null && pts.length > (closed ? 3 : 2)) { pts.splice(i, 1); fit(); draw(); onChange(pts.map((p) => [...p]), true); }
      return;
    }
    if (i !== null) drag = { i };
    else {
      const k = segmentAt(px, py);
      if (k === null) return;
      const [x, y] = fromPx(px, py), p = [0, 0];
      place(p, x, y, e.shiftKey);
      pts.splice(k, 0, p);
      drag = { i: k, added: true };
    }
    canvas.setPointerCapture(e.pointerId);
    draw();
  });
  canvas.addEventListener("pointermove", (e) => {
    const [px, py] = at(e);
    if (!drag) { const h = pointAt(px, py); if (h !== hover) { hover = h; draw(); } canvas.style.cursor = h !== null ? "grab" : segmentAt(px, py) !== null ? "copy" : "default"; return; }
    const [x, y] = fromPx(px, py);
    place(pts[drag.i], x, y, e.shiftKey);
    drag.moved = true;
    draw();
    onChange(pts.map((p) => [...p]), false);
  });
  canvas.addEventListener("pointerup", () => {
    if (!drag) return;
    const changed = drag.moved || drag.added;
    drag = null;
    fit(); draw();
    if (changed) onChange(pts.map((p) => [...p]), true);
  });
  canvas.addEventListener("dblclick", (e) => {
    const i = pointAt(...at(e));
    if (i === null || !round) return;
    if (pts[i][2] === 1) pts[i].length = 2; else pts[i][2] = 1;
    draw();
    onChange(pts.map((p) => [...p]), true);
  });
  new ResizeObserver(() => { fit(); draw(); }).observe(canvas);
  fit(); draw();
  return {
    set(points, curve) { if (drag) return; pts = points.map((p) => [...p]); round = curve; fit(); draw(); },
  };
}
