// An interior from a scene file: the slab under it (it follows the rooms: a plan needn't be a rectangle), a floor per
// room (wood, or tiles), the walls with their doors and windows, cut like an architectural section, and a soft shadow
// under it all. Exterior walls ("ext") are full height and fold down when they face the camera (faceCamera);
// interior walls ("int") are cut low. Exterior walls go round the plan clockwise seen from above, so their outside is
// on the left of a → b. A room's floor and the walls can be made of a material (a room's material: "@oak", its floor
// colour tints it; wallStyle.material: the walls'), from the scene's own materials or the library's. Roofs (gable, hip,
// flat: on the outside walls' tops; showRoofs(false) to look in) and straight stairs, solid steps from the floor up.
import * as THREE from "three";
import { box, mat, floorTexture, FLOOR_PATTERNS } from "../core/kit.js";
import { ClippingGroup } from "../core/renderer.js";
import { findMaterial, standardMaterial, needsUVs, metreUVs } from "../core/materials.js";
import { LID_LAYER } from "./lighting.js";
import { levelOf, levelsOf, floorHeight, wallHeight, stairsRise, stairsSteps, wallJoins, wallThickness, roomPoints, insidePolygon, stairsLayout, fitRoomToWalls, stairwellsAt } from "./data.js";
import { railingAlong } from "./fences.js";
import { buildRoof, roofGeometry, roofLevel } from "./roofs.js";

/** A wall's piece, its faces sorted by which way they look (in the wall's own numbers): group 0 its top, bottom, ends;
 *  1 its left side (+z); 2 its right side (−z). Then each side can be its own room's wall. */
function sideGroups(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, n = pos.count / 3;
  const buckets = [[], [], []];
  for (let k = 0; k < n; k++) {
    const nz = (nor.getZ(k * 3) + nor.getZ(k * 3 + 1) + nor.getZ(k * 3 + 2)) / 3;
    buckets[nz > 0.5 ? 1 : nz < -0.5 ? 2 : 0].push(k);
  }
  const P = [], N = [], U = [], out = new THREE.BufferGeometry();
  let at = 0;
  buckets.forEach((list, b) => {
    for (const k of list) for (let v = k * 3; v < k * 3 + 3; v++) {
      P.push(pos.getX(v), pos.getY(v), pos.getZ(v)); N.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      if (uv) U.push(uv.getX(v), uv.getY(v));
    }
    out.addGroup(at, list.length * 3, b);
    at += list.length * 3;
  });
  out.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  if (uv) out.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  return out;
}

/** A solid from a four-cornered outline ([[u, v]…], round one way) from y0 up to y1: flat faces, in its own numbers. */
function prism(quad, y0, y1) {
  const pos = [], tri = (a, b, c) => pos.push(...a, ...c, ...b);   // (wound so each face looks out: lit from outside)
  const B = quad.map(([u, v]) => [u, y0, v]), T = quad.map(([u, v]) => [u, y1, v]);
  tri(T[0], T[2], T[1]); tri(T[0], T[3], T[2]);   // (the top, the bottom: facing up, facing down)
  tri(B[0], B[1], B[2]); tri(B[0], B[2], B[3]);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; tri(B[k], T[k], T[j]); tri(B[k], T[j], B[j]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/**
 * An outline ([[x, z]…]) made into a flat solid, thick, its top at y: a room's floor, a slab. Its uvs in metres.
 * wells (convex outlines, stairwellsAt's): left open, where stairs go up through it.
 */
function slabOf(pts, y, thick, wells = []) {
  const pieces = cutWells(pts, wells);
  const shapes = pieces.map((o) => new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(shapes, { depth: thick, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);   // (its outline lies flat, its depth goes up)
  g.translate(0, y - thick, 0);
  return g;
}

/**
 * An outline with the stairwells taken out of it → its pieces (just itself, if none is in it): it in triangles, each
 * clipped round each well (a well's outside, a side at a time).
 */
function cutWells(pts, wells) {
  const box = (o) => o.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const B = box(pts), hit = wells.filter((w) => { const b = box(w); return b[0] < B[2] && b[2] > B[0] && b[1] < B[3] && b[3] > B[1]; });
  if (!hit.length) return [pts];
  const area = (o) => { let a = 0; for (let k = 0; k < o.length; k++) { const p = o[k], q = o[(k + 1) % o.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  // (a convex piece kept on one side of a line: Sutherland–Hodgman)
  const clip = (o, a, b, keepLeft) => {
    const side = (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * (keepLeft ? 1 : -1);
    const out = [];
    for (let k = 0; k < o.length; k++) {
      const p = o[k], q = o[(k + 1) % o.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out.length >= 3 && Math.abs(area(out)) > 1e-6 ? out : null;
  };
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []).map((t) => t.map((i) => pts[i]));
  let pieces = tris;
  for (const w of hit) {
    const ccw = area(w) > 0, next = [];
    for (let rest of pieces) {
      for (let k = 0; k < w.length && rest; k++) {
        const a = w[k], b = w[(k + 1) % w.length];
        const outside = clip(rest, a, b, !ccw);
        if (outside) next.push(outside);
        rest = clip(rest, a, b, ccw);
      }
    }
    pieces = next;
  }
  return pieces.map((o) => (area(o) < 0 ? o : [...o].reverse()));
}

/**
 * :eye-off: A wall, a roof or a slab that says invisible: true isn't drawn, but its shadows stay (the sun's and the
 * lamps') and nothing clicks it: a roof hidden over a house still shades it. Its meshes say unseen (the renderer leaves
 * them out of what the camera draws: core/renderer.js).
 */
const noRay = () => {};
function unseen(o) {
  o.traverse((m) => { if (!m.isMesh) return; m.raycast = noRay; m.userData.unseen = true; });
  o.userData.unseen = true;
}

/** How a wall is shown (w.show, wallStyle.show): see buildRooms. */
export const WALL_SHOWS = ["auto", "full", "cutaway", "cut"];
export const WALL_STYLE = { color: "#F3EEE6", cap: "#4A4440", extH: 2.6, intH: 1.15, rimH: 0.28, doorH: 2.1, slab: "#D2C6B6" };

/** Build the interior in root (scene metres). rooms: resolveScene's. → { floors: { id: { mat, glow } }, catcher, glass, faceCamera(dir, dt) } */
export function buildRooms(root, json, rooms, center, reuse = null) {
  const S = { ...WALL_STYLE, ...json.wallStyle };
  const materialOf = (v) => (typeof v === "string" && v ? findMaterial(v.replace(/^@/, ""), json.materials) : null);
  // the walls' material (in their colour, unless they have none of their own); the caps stay plain
  const wallMat = materialOf(S.material), wallM = wallMat && standardMaterial(wallMat, { tint: json.wallStyle?.color || wallMat.color });

  // the floors (levels): each thing at its floor's height, its walls as high as that floor says; tagged with it (the
  // editor shows a floor and what's below it)
  // (a floor's walls: its own height, else up to the floor above: data.js floorHeight)
  const lv = (id) => { const l = levelOf(json, id); return { y: id == null ? 0 : l.y ?? 0, extH: floorHeight(json, id), intH: Math.min(l.h ?? S.intH, S.intH) }; };
  const tag = (o, id) => { o.userData.level = id ?? null; return o; };
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: 0.12 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(center.x, Math.min(0, levelsOf(json)[0].y ?? 0) - 0.31, center.z);
  catcher.receiveShadow = true;
  root.add(catcher);
  // each room fitted to its walls (data.js fitRoomToWalls): its floor flush with them, its slab out to their outer faces
  const outlineOf = (r) => r.points || [[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]];
  const fits = {};
  for (const [id, r] of Object.entries(rooms)) fits[id] = fitRoomToWalls(outlineOf(r), json.walls || [], r.level ?? null);
  const slabs = [...Object.entries(rooms).map(([id, r]) => ({ ...r, fit: fits[id] })), ...(json.slabs || []).map((s, i) => ({ x: s.rect[0], z: s.rect[1], w: s.rect[2], d: s.rect[3], color: s.color, level: s.level, slab: i, invisible: s.invisible }))];
  // (where stairs come up through a floor: left open)
  const wellsAt = {}, wellsOf = (y) => (wellsAt[y.toFixed(3)] ??= stairwellsAt(json, y));
  const grown = (r, g) => [[r.x - g, r.z - g], [r.x + r.w + g, r.z - g], [r.x + r.w + g, r.z + r.d + g], [r.x - g, r.z + r.d + g]];
  for (const r of slabs) {
    // (a room of any shape: its slab is its outline; else a box a little bigger than it)
    const y = lv(r.level).y, wells = wellsOf(y), opened = !r.points && !r.fit?.fitted && cutWells(grown(r, 0.15), wells).length > 1;
    const m = r.fit?.fitted
      ? tag(new THREE.Mesh(slabOf(r.fit.slab, y - 0.02, 0.3, wells), mat(r.color || S.slab)), r.level)
      : r.points || opened
      ? tag(new THREE.Mesh(slabOf(r.points || grown(r, 0.15), y - 0.02, 0.3, wells), mat(r.color || S.slab)), r.level)
      : tag(box(root, r.w + 0.3, 0.3, r.d + 0.3, r.color || S.slab, r.x + r.w / 2, y - 0.32, r.z + r.d / 2, { r: 0.02 }), r.level);
    if (r.points || r.fit?.fitted || opened) { m.castShadow = m.receiveShadow = true; root.add(m); }
    m.userData.blocks = true;
    if (r.slab !== undefined) m.userData.slab = r.slab;
    if (r.invisible === true) unseen(m);   // (a floor with no room: the landing… the editor picks it by it)
  }

  const floors = {};
  for (const [id, r] of Object.entries(rooms)) {
    const fm = materialOf(r.material);
    if (!r.floor && !fm) continue;
    let m;
    if (fm) m = standardMaterial(fm, { tint: r.floor, emissive: "#FFD9A0", emissiveIntensity: 0 });
    else {
      const pat = json.rooms?.[id]?.pattern || (r.tiles ? "tiles" : "planks"), k = FLOOR_PATTERNS[pat]?.repeat ?? 1;   // (its pattern)
      const tex = floorTexture(r.floor, pat);
      tex.repeat.set(r.w * k, r.d * k);
      tex.userData = { perMetre: k };
      m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: "#FFD9A0", emissiveIntensity: 0 });
    }
    const fy = lv(r.level).y - 0.02;
    let f;
    const fit = fits[id], wells = wellsOf(lv(r.level).y);
    const outline = fit?.fitted ? fit.pts : r.points || (cutWells(grown(r, 0), wells).length > 1 ? grown(r, 0) : null);
    if (outline) {   // (any shape, or fitted to its walls: its outline, its middle where its box's middle is, so it moves like a rect one)
      const cx = r.x + r.w / 2, cz = r.z + r.d / 2;
      f = new THREE.Mesh(slabOf(outline.map(([x, z]) => [x - cx, z - cz]), 0.02, 0.04, wells.map((w) => w.map(([x, z]) => [x - cx, z - cz]))), m);
      if (!fm) { const k = m.map.userData?.perMetre ?? 1; m.map.repeat.set(k, k); }   // (its uvs are metres)
      else if (needsUVs(fm)) metreUVs(f.geometry, [1, 1, 1], [cx, fy, cz]);
      f.position.set(cx, fy, cz);
    } else {
      f = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), m);
      if (fm && needsUVs(fm)) metreUVs(f.geometry, [1, 1, 1], [r.x + r.w / 2, fy, r.z + r.d / 2]);
      f.position.set(r.x + r.w / 2, fy, r.z + r.d / 2);
    }
    tag(f, r.level);
    f.receiveShadow = true;
    f.name = `floor:${id}`;
    f.userData.room = id;   // (which room: the editor picks rooms by it)
    root.add(f);
    floors[id] = { mat: m, glow: 0 };
  }

  const glass = new THREE.MeshStandardMaterial({ color: "#BFE3F2", transparent: true, opacity: 0.32, roughness: 0.05, emissive: "#FFC877", emissiveIntensity: 0 });
  // ── The walls: each one whole, full height, and cut by a plane of its own that slides down it (what's above isn't
  // drawn: a section, like a plan), with a dark cap riding on the cut. How each one is shown (w.show, else
  // wallStyle.show): "full" (always up), "cutaway" (lowers to its cut when it stands between the camera and what you
  // look at), "cut" (always cut), "auto" (an outside wall: cutaway, down to the rim; an inside one: cut at intH).
  // showWalls("up" | "cutaway" | "down") is the viewer's: every wall up, each as it says, or every wall cut.
  // the caps: the cut through the wall, in its own colour a good deal darker (a section, as on a plan), unless the
  // style says its own (wallStyle.cap)
  const capMat = mat(json.wallStyle?.cap || "#" + new THREE.Color(S.color).multiplyScalar(0.62).getHexString());
  const walls = [], joins = wallJoins(json);
  // 🚪 the doors that move (and the windows' shutters): { name, kind, at (where, in the scene's numbers), auto, rest,
  // want, cur, apply(v) }: v 0 shut … 1 open
  const doors = [];
  // (the rooms each side of a wall: its side is that room's wall, its skirting that room's)
  const roomList = Object.entries(json.rooms || {}).map(([id, r]) => ({ id, r, pts: roomPoints(r), level: r.level ?? null }));
  const roomBeside = (w, at) => roomList.find((x) => x.level === (w.level ?? null) && insidePolygon(x.pts, at[0], at[1]))?.r || null;
  const sideMaterial = (room) => {
    const own = room?.wall, m = materialOf(own?.material);
    if (m) return standardMaterial(m, { tint: own.color || m.color });
    if (own?.color) return mat(own.color);
    return wallM || mat(S.color);
  };
  const ceilings = new THREE.Group();
  ceilings.name = "ceilings";
  ceilings.visible = false;   // (only with the walls up: showWalls("up"))
  root.add(ceilings);
  (json.walls || []).forEach((w, index) => {
    const a = new THREE.Vector2(...w.a), b = new THREE.Vector2(...w.b);
    const len = a.distanceTo(b), dir = b.clone().sub(a).normalize();
    const ext = w.kind === "ext", t = wallThickness(w), L = lv(w.level), H = wallHeight(json, w);   // (its own, up to a floor, or its floor's)
    // (where each side of it starts and ends, along it: past its ends, or short of them, where it meets the others)
    const J = joins[index], ends = { l0: -J.a.l, r0: -J.a.r, l1: len + J.b.l, r1: len + J.b.r };
    const show = WALL_SHOWS.includes(w.show) ? w.show : WALL_SHOWS.includes(S.show) ? S.show : "auto";
    const mode = show === "auto" ? (ext ? "cutaway" : "cut") : show;
    const cutH = Math.min(H, w.cutH ?? S.cutH ?? (show === "auto" && ext ? S.rimH : L.intH));
    const g = tag(reuse?.take("ClippingGroup", () => new ClippingGroup()) ?? new ClippingGroup(), w.level);   // (WebGPU cuts it by the group's plane, WebGL by its materials')
    g.position.set(a.x, L.y, a.y);
    g.rotation.y = -Math.atan2(dir.y, dir.x);
    g.userData.wall = index;   // (which wall: the editor picks walls by it)
    root.add(g);
    // its own materials (its own cut): the wall's, the window frames', the glass (kept like the scene's glass)
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    const own = (m) => { const c = m.clone(); c.clippingPlanes = [plane]; c.clipShadows = true; return c; };
    g.clippingPlanes = [plane];
    g.clipShadows = true;
    // each side: the room it looks into (just past its middle that side), its wall's colour or material
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2], nl = [-dir.y, dir.x], hw0 = t / 2 + 0.25;
    const leftRoom = roomBeside(w, [mid[0] + nl[0] * hw0, mid[1] + nl[1] * hw0]), rightRoom = roomBeside(w, [mid[0] - nl[0] * hw0, mid[1] - nl[1] * hw0]);
    const sides = [own(wallM || mat(S.color)), own(sideMaterial(leftRoom)), own(sideMaterial(rightRoom))];
    const patterned = sides.some((m) => m.map || m.normalMap || m.roughnessMap);
    const wallMine = sides[0], frameMine = own(mat("#FFFFFF")), glassMine = own(glass);
    const START = -Infinity, END = Infinity, hw = t / 2;
    // the outline of a stretch of it, from s to e along it (START, END: its ends, each side where it meets the others)
    const quad = (s0, e0) => [
      [s0 === START ? ends.l0 : s0, hw], [e0 === END ? ends.l1 : e0, hw], [e0 === END ? ends.r1 : e0, -hw], [s0 === START ? ends.r0 : s0, -hw],
    ];
    const piece = (s0, e0, y0, y1) => {
      const q = quad(s0, e0);
      if (!(Math.max(q[1][0], q[2][0]) - Math.min(q[0][0], q[3][0]) > 0.001 && y1 - y0 > 0.001)) return null;
      let geo = prism(q, y0, y1);
      if (patterned) geo = metreUVs(geo, [1, 1, 1], [0, 0, 0]);   // (along the wall: bricks, wallpaper line up)
      const mesh = new THREE.Mesh(sideGroups(geo), sides);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.blocks = true;   // (the wall itself: a lamp's light stops at it, cut or not)
      g.add(mesh);
      return mesh;
    };
    const start = START, end = END;
    // (an arch: an opening down to the floor, its top round: up to top, at its middle)
    const ops = (w.openings || []).map((o, j) => ({ ...o, j })).sort((p, q) => p.from - q.from).map((o) => {
      const arch = o.type === "arch", door = o.type === "door" || arch || (o.type === "window" && o.style === "french");   // (to the floor)
      const top = arch ? Math.min(o.top ?? 2.25, H - 0.05) : o.type === "door" ? Math.min(S.doorH, H - 0.1) : Math.min(o.top ?? 2.15, H - 0.05);
      return { ...o, arch, door, window: o.type === "window", bottom: door ? 0 : o.sill ?? 0.9, top, spring: arch ? Math.max(0.3, top - (o.to - o.from) / 2) : top };
    });
    // over an arch: the wall down to its round top
    const archTop = (o) => {
      const r = (o.to - o.from) / 2, rise = o.top - o.spring, shape = new THREE.Shape();
      shape.moveTo(o.from, o.spring); shape.lineTo(o.from, H); shape.lineTo(o.to, H); shape.lineTo(o.to, o.spring);
      shape.absellipse(o.from + r, o.spring, r, rise, 0, Math.PI, false);
      let geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -t / 2);
      if (patterned) geo = metreUVs(geo, [1, 1, 1], [0, 0, 0]);
      const mesh = new THREE.Mesh(sideGroups(geo), sides);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.blocks = true;   // (the wall itself: a lamp's light stops at it, cut or not)
      g.add(mesh);
    };
    // where it is in the scene (its middle, at a height), for a door that opens when someone comes by
    g.updateMatrix();
    const inScene = (u, y) => new THREE.Vector3(u, y, 0).applyMatrix4(g.matrix);
    // which side is outside (no room there): a window's shutters go that side
    const outside = !rightRoom ? -1 : !leftRoom ? 1 : -1;
    const moving = (o, kind, rest, apply) => {
      doors.push({ name: o.name || `wall${index}.${o.j}`, kind, at: inScene((o.from + o.to) / 2, 1), auto: !!o.auto, rest, want: rest, cur: rest, apply });
      apply(rest);
    };
    // 🚪 a door: its frame, its leaf (or leaves, or a panel that slides or rolls up) and handle; style says which (none: a gap)
    const buildDoor = (o) => {
      const fm = own(mat(o.frame || "#FFFFFF")), lm = own(mat(o.color || "#B98A5E")), hm = own(mat("#C9CDD3"));
      const F = 0.05, u0 = o.from + F, u1 = o.to - F, W = u1 - u0, LH = o.top - F - 0.01;
      box(g, F, o.top, t + 0.03, "#FFFFFF", o.from + F / 2, 0, 0, { r: 0, m: fm });
      box(g, F, o.top, t + 0.03, "#FFFFFF", o.to - F / 2, 0, 0, { r: 0, m: fm });
      box(g, o.to - o.from, F, t + 0.03, "#FFFFFF", (o.from + o.to) / 2, o.top - F, 0, { r: 0, m: fm });
      const swing = o.swing === "right" ? -1 : 1, atB = o.hinge === "b";
      if (o.style === "sliding" || o.style === "garage") {
        const panel = new THREE.Group(), v = o.style === "sliding" ? swing * (hw + 0.03) : 0;
        panel.position.set(u0, 0, v);
        g.add(panel);
        box(panel, W, LH, 0.04, "#B98A5E", W / 2, 0.005, 0, { r: 0.004, m: lm });
        if (o.style === "sliding") box(panel, 0.03, 0.25, 0.06, "#C9CDD3", atB ? W - 0.08 : 0.08, 0.9, 0, { m: hm });
        else for (let k = 1; k < 6; k++) box(panel, W, 0.012, 0.05, "#000000", W / 2, (LH * k) / 6, 0, { r: 0, m: own(mat("#8C6A4A")) });   // (a garage door's ribs)
        moving(o, "door", o.open ?? 0, (x) => {
          if (o.style === "sliding") panel.position.x = u0 + (atB ? 1 : -1) * x * W;   // (it slides along the wall, its hinge side's way)
          else panel.position.y = x * (LH - 0.15);   // (it rolls up into the wall)
        });
        return;
      }
      const leaves = [];
      const leaf = (from, width, hingeAtStart) => {
        const pivot = new THREE.Group();
        pivot.position.set(hingeAtStart ? from : from + width, 0, 0);
        g.add(pivot);
        const k = hingeAtStart ? 1 : -1;
        box(pivot, width - 0.004, LH, 0.04, "#B98A5E", (k * width) / 2, 0.005, 0, { r: 0.004, m: lm });
        box(pivot, 0.03, 0.03, 0.12, "#C9CDD3", k * (width - 0.08), 1.0, 0, { m: hm });   // (its handle, both sides)
        leaves.push({ pivot, k });
      };
      if (o.style === "double") { leaf(u0, W / 2, true); leaf(u0 + W / 2, W / 2, false); }
      else leaf(u0, W, !atB);
      // (open: the leaf turns round its hinge, a quarter turn, into the side it swings to)
      moving(o, "door", o.open ?? 0, (x) => { for (const l of leaves) l.pivot.rotation.y = -l.k * swing * x * (Math.PI / 2); });
    };
    // 🪟 a window: its frame, its glass (round, or to the floor with a bar down the middle), its shutters outside
    const buildWindow = (o) => {
      const fm = own(mat(o.frame || "#FFFFFF")), W = o.to - o.from, Hh = o.top - o.bottom, mid = (o.from + o.to) / 2;
      if (o.style === "round") {
        const r = Math.min(W, Hh) / 2 - 0.04, cy = (o.bottom + o.top) / 2, shape = new THREE.Shape();
        shape.moveTo(o.from, o.bottom); shape.lineTo(o.to, o.bottom); shape.lineTo(o.to, o.top); shape.lineTo(o.from, o.top); shape.lineTo(o.from, o.bottom);
        const hole = new THREE.Path(); hole.absarc(mid, cy, r, 0, Math.PI * 2, true); shape.holes.push(hole);
        let geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 28 }).translate(0, 0, -hw);
        if (patterned) geo = metreUVs(geo, [1, 1, 1], [0, 0, 0]);
        g.add(new THREE.Mesh(sideGroups(geo), sides));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 36), fm);
        ring.position.set(mid, cy, 0);
        const gl = new THREE.Mesh(new THREE.CircleGeometry(r, 36), glassMine);
        gl.position.set(mid, cy, 0);
        gl.material.side = THREE.DoubleSide;
        g.add(ring, gl);
      } else {
        box(g, W, 0.04, t + 0.08, "#FFFFFF", mid, o.bottom, 0, { r: 0.01, m: fm });
        const gl = new THREE.Mesh(new THREE.BoxGeometry(W, Hh, 0.02), glassMine);
        gl.position.set(mid, (o.bottom + o.top) / 2, 0);
        g.add(gl);
        if (o.style === "french") box(g, 0.05, Hh, 0.06, "#FFFFFF", mid, o.bottom, 0, { r: 0, m: fm });   // (two panes)
      }
      if (!o.shutters) return;
      const sm = own(mat(typeof o.shutters === "string" ? o.shutters : "#4F7A5A")), v = outside * (hw + 0.03), leaves = [];
      for (const [from, hingeAtStart] of [[o.from, true], [o.to, false]]) {
        const pivot = new THREE.Group();
        pivot.position.set(from, 0, v);
        g.add(pivot);
        const k = hingeAtStart ? 1 : -1;
        box(pivot, W / 2 - 0.01, Hh, 0.03, "#4F7A5A", (k * W) / 4, o.bottom, 0, { r: 0.004, m: sm });
        for (let q = 1; q < 6; q++) box(pivot, W / 2 - 0.05, 0.012, 0.04, "#000000", (k * W) / 4, o.bottom + (Hh * q) / 6, 0, { r: 0, m: own(mat("#3E6249")) });
        leaves.push({ pivot, k });
      }
      // (open: folded back flat against the wall, outside)
      moving(o, "shutters", o.open ?? 1, (x) => { for (const l of leaves) l.pivot.rotation.y = l.k * (outside < 0 ? 1 : -1) * x * Math.PI * 0.97; });
    };
    let cur = start;
    for (const o of ops) {
      piece(cur, o.from, 0, H);
      if (o.arch) archTop(o); else piece(o.from, o.to, o.top, H);   // (over a door, a window, an arch)
      if (o.window) {
        piece(o.from, o.to, 0, o.bottom);
        buildWindow(o);
      } else if (o.type === "door" && o.style) buildDoor(o);
      cur = o.to;
    }
    piece(cur, end, 0, H);
    // skirting: along each side whose room wants it (true, or its colour), not across a door or an arch
    for (const [sg, room] of [[1, leftRoom], [-1, rightRoom]]) {
      if (!room?.skirting) continue;
      const sm = mat(typeof room.skirting === "string" ? room.skirting : "#F4F1EA"), s0 = sg > 0 ? ends.l0 : ends.r0, s1 = sg > 0 ? ends.l1 : ends.r1;
      let runs = [[s0, s1]];
      for (const o of ops) if (o.door) runs = runs.flatMap(([p, q]) => (o.to <= p || o.from >= q ? [[p, q]] : [[p, o.from], [o.to, q]].filter(([x, y]) => y - x > 0.02)));
      for (const [p, q] of runs) {
        const v0 = sg > 0 ? hw + 0.012 : -hw, v1 = sg > 0 ? hw : -hw - 0.012;
        const sk = new THREE.Mesh(prism([[p, v0], [q, v0], [q, v1], [p, v1]], 0, 0.08), sm);
        sk.receiveShadow = true;
        g.add(sk);
      }
    }
    // the caps: over what's solid at height h (not a door's gap, not a window's glass)
    let caps = [], capKey = "";
    const solidAt = (h) => {
      let out = [[start, end]];
      for (const o of ops) if (h > o.bottom && h < o.top) out = out.flatMap(([p, q]) => (o.to <= p || o.from >= q ? [[p, q]] : [[p, o.from], [o.to, q]].filter(([x, y]) => y - x > 0.005)));
      return out;
    };
    const capAt = (h) => {
      const segs = h < H - 0.001 ? solidAt(h) : [], key = JSON.stringify(segs);
      if (key !== capKey) {   // (where it's solid changed: its caps made again, each the outline of that stretch)
        for (const c of caps) { g.remove(c); c.geometry.dispose(); }
        // (as wide as the wall, a hair over, so it doesn't flicker with its sides; no lip)
        caps = segs.map(([p, q]) => { const c = new THREE.Mesh(prism(quad(p, q).map(([u, v]) => [u, v * ((t + 0.002) / t)]), 0, 0.012), capMat); c.receiveShadow = true; if (w.invisible === true) unseen(c); g.add(c); return c; });
        capKey = key;
      }
      for (const c of caps) c.position.y = h;
    };
    if (w.invisible === true) unseen(g);
    walls.push({ g, mode, autoExt: show === "auto" && ext, H, cutH, h: mode === "cut" ? cutH : H, plane, glassMine, normal: new THREE.Vector2(dir.y, -dir.x), mid: a.clone().add(b).multiplyScalar(0.5), capAt, shownH: -1 });
  });
  // ceilings: a room's (true, or its colour), at its walls' top; seen with the walls up
  for (const { r, pts, level } of roomList) {
    if (!r.ceiling) continue;
    const L = lv(level), c = new THREE.Mesh(slabOf(pts, L.y + L.extH, 0.03, wellsOf(L.y + L.extH)), mat(typeof r.ceiling === "string" ? r.ceiling : "#F7F5F0"));
    c.material.side = THREE.DoubleSide;
    c.receiveShadow = true;
    ceilings.add(tag(c, level));
  }
  // where the walls are cut now: each one's plane (in the world's numbers) and its cap
  const v = new THREE.Vector3();
  function cutWalls() {
    for (const w of walls) {
      const up = w.h >= w.H - 0.001;
      w.plane.constant = up ? 1e6 : w.g.localToWorld(v.set(0, w.h, 0)).y;
      if (Math.abs(w.h - w.shownH) > 1e-4) { w.capAt(w.h); w.shownH = w.h; }
    }
  }
  root.updateMatrixWorld(true);
  cutWalls();

  // the roofs (a gable, a hip or a flat one over a rectangle, on top of the outside walls) and the stairs
  const roofs = new THREE.Group();
  roofs.name = "roofs";
  root.add(roofs);
  const isRoofPart = (o) => { for (let x = o; x && x !== root; x = x.parent) if (x === roofs) return true; return false; };
  (json.roofs || []).forEach((r, index) => {   // (🏠 scene/roofs.js: any outline, auto, what's on it)
    const g = tag(buildRoof(json, r, materialOf, standardMaterial), roofLevel(json, r));
    g.userData.roof = index;   // (the editor picks it by it)
    if (r.invisible === true) unseen(g);
    roofs.add(g);
  });
  (json.stairs || []).forEach((st, index) => {
    const g = tag(new THREE.Group(), st.level);
    g.position.set(st.at[0], lv(st.level).y, st.at[1]);
    g.rotation.y = st.turn || 0;
    g.userData.stairs = index;
    root.add(g);
    const sm = materialOf(st.material) && standardMaterial(materialOf(st.material), { tint: st.color });
    const S2 = stairsLayout(json, st), color = st.color || STAIRS_COLOR;
    // each step (and landing) a block from the floor up: a solid flight; a spiral's, wedges round a pole
    for (const tr of S2.treads) box(g, tr.x1 - tr.x0, tr.top, tr.z1 - tr.z0, color, (tr.x0 + tr.x1) / 2, 0, (tr.z0 + tr.z1) / 2, { r: 0.008, m: sm || undefined });
    for (const wd of S2.wedges) {
      const shape = new THREE.Shape(), sg = st.side === "left" ? 1 : -1;
      const pt = (a, r) => new THREE.Vector2(Math.sin(sg * a) * r, -Math.cos(sg * a) * r);   // (in the shape's plane: x, −z)
      const steps = 6, p0 = pt(wd.a0, wd.r0);
      shape.moveTo(p0.x, p0.y);
      for (let q = 0; q <= steps; q++) { const p = pt(wd.a0 + ((wd.a1 - wd.a0) * q) / steps, wd.r1); shape.lineTo(p.x, p.y); }
      const p1 = pt(wd.a1, wd.r0);
      shape.lineTo(p1.x, p1.y);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, wd.top - 0.07, 0);
      const m = new THREE.Mesh(geo, sm || mat(color));
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    // its top landing (data.js: on to the floor up there), as thick as a floor's slab
    if (S2.landing) {
      const ln = new THREE.Mesh(slabOf(S2.landing.pts, S2.landing.top - 0.002, S2.landing.thick), sm || mat(color));
      ln.castShadow = ln.receiveShadow = true;
      ln.name = "landing";
      g.add(tag(ln, S2.landing.level));   // (on the floor up there: shown with it)
    }
    if (S2.pole) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(S2.pole.r, S2.pole.r, S2.pole.h, 16), mat("#8A8F98")); pole.position.y = S2.pole.h / 2; g.add(pole); }
    // its railings: along both sides, the outside only (the first edge: outside the turn), or none
    const which = st.railing ?? "both";
    if (which !== "none") (which === "outside" ? S2.edges.slice(0, 1) : S2.edges).forEach((e) => railingAlong(g, e.map(([x, z, y]) => new THREE.Vector3(x, y, z)), { height: 0.9, color: st.railingColor || "#5C5F66" }));
  });

  // :lamp: what stops lamps' light, whatever's shown: an invisible copy (only lamps' shadows see it: LID_LAYER) of each
  // wall whole (not its doors, its glass: their light goes through an open door, a window), each slab and each roof, at
  // full height even when the view cuts the walls, hides a floor or the roofs; the sun's shadows don't see them (a
  // house looked into from above stays lit by the sun)
  const blockers = new THREE.Group();
  blockers.name = "lightBlockers";
  blockers.userData.blockers = true;
  const lidMat = new THREE.MeshBasicMaterial();   // (never drawn by a camera: LID_LAYER; writing depth, so a shadow's picture has it)
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const copyOf = (m) => {
    const c = new THREE.Mesh(m.geometry, lidMat);
    c.matrixAutoUpdate = false;
    c.matrix.multiplyMatrices(toRoot, m.matrixWorld);
    c.layers.set(LID_LAYER);
    c.castShadow = true;
    blockers.add(c);
  };
  root.traverse((o) => { if (o.isMesh && (o.userData.blocks || o.userData.blocks === undefined && o.castShadow && isRoofPart(o))) copyOf(o); });
  // :lamp: each room's lid: an invisible ceiling at its walls' top (out to their outer faces, the stairwells open) that
  // only lamps' shadows see (LID_LAYER): their light stays in the room, as with a ceiling; lid: false: none (a room open
  // to the one above, a courtyard)
  for (const { id, r, pts, level } of roomList) {
    if (r.lid === false) continue;
    const L = lv(level), y = L.y + L.extH, outline = fits[id]?.fitted ? fits[id].slab : pts;
    const lid = new THREE.Mesh(slabOf(outline, y - 0.03, 0.06, wellsOf(y)), lidMat);   // (just under the walls' top: below the floor up there, not shading it)
    lid.layers.set(LID_LAYER);
    lid.castShadow = true;
    lid.name = `lid:${id}`;
    lid.userData.lid = id;
    blockers.add(lid);
  }
  root.add(blockers);

  // what's looked at, when no one says: the middle of the rooms
  const rs = Object.values(rooms), middle = rs.length
    ? new THREE.Vector2(rs.reduce((n, r) => n + r.x + r.w / 2, 0) / rs.length, rs.reduce((n, r) => n + r.z + r.d / 2, 0) / rs.length)
    : new THREE.Vector2(center.x, center.z);
  let wallsMode = "cutaway";
  const q = new THREE.Quaternion(), d = new THREE.Vector3(), at = new THREE.Vector3();
  /**
   * Every frame: the walls that stand between the camera and what it looks at lower to their cut (dir: the camera's
   * world direction; looking: what it looks at, in the world's numbers, else the middle of the rooms).
   */
  function faceCamera(dir, dt, looking) {
    root.getWorldQuaternion(q).invert();
    d.copy(dir).applyQuaternion(q);   // (in the scene's numbers: it may be turned)
    const T = looking ? (() => { root.worldToLocal(at.copy(looking)); return new THREE.Vector2(at.x, at.z); })() : middle;
    for (const w of walls) {
      // (an outside wall left on auto: in the way of the middle of the rooms, as always, wherever the camera looks)
      const camSide = -(w.normal.x * d.x + w.normal.y * d.z), lookSide = w.normal.dot((w.autoExt ? middle : T).clone().sub(w.mid));
      // (in the way: the camera on one side of it, what's looked at on the other)
      const between = (camSide > 0.2 && lookSide < -0.05) || (camSide < -0.2 && lookSide > 0.05);
      const want = wallsMode === "up" ? w.H : wallsMode === "down" ? w.cutH
        : w.mode === "full" ? w.H : w.mode === "cut" ? w.cutH : between ? w.cutH : w.H;
      w.h += (want - w.h) * Math.min(1, dt * 8);
      if (Math.abs(want - w.h) < 0.002) w.h = want;
      w.glassMine.emissiveIntensity = glass.emissiveIntensity;   // (the windows glow with the scene's glass)
      w.glassMine.opacity = glass.opacity;
    }
    cutWalls();
  }
  /** The viewer's walls: "up" (every wall full height), "cutaway" (each as it says: the default) or "down" (every wall cut). */
  function showWalls(m) { wallsMode = ["up", "down"].includes(m) ? m : "cutaway"; ceilings.visible = wallsMode === "up"; }
  // (a wall's cut is a clipping plane: the renderer has to do them)
  for (const w of walls) for (const c of w.g.children) if (c.isMesh) { c.onBeforeRender = (r) => { r.localClippingEnabled = true; }; break; }
  /** The roofs shown or not (looking in from above: not). */
  const showRoofs = (on) => { roofs.visible = !!on; };
  /** Every frame: each door (and shutter) on its way to where it's going (dt: seconds). */
  function tickDoors(dt) {
    for (const d of doors) {
      if (Math.abs(d.want - d.cur) < 1e-4) continue;
      d.cur += (d.want - d.cur) * Math.min(1, dt * 5);
      if (Math.abs(d.want - d.cur) < 0.002) d.cur = d.want;
      d.apply(d.cur);
    }
  }
  /** A door (or a window's shutters) by its name (an opening's name, else "wall3.0"): { name, open(v = 1), close(),
   *  toggle(), opened (0 … 1, where it's going) }, or null. */
  function door(name) {
    const d = doors.find((x) => x.name === name);
    return d ? doorControl(d) : null;
  }
  return { floors, catcher, glass, faceCamera, showRoofs, showWalls, doors, tickDoors, door };
}
/** What a door (a window's shutters, a gate) can be told: open(v = 1), close(), toggle(); opened: where it's going. */
export function doorControl(d) {
  {
    return {
      name: d.name, kind: d.kind, get opened() { return d.want; }, get auto() { return d.auto; },
      open(v = 1) { d.want = Math.max(0, Math.min(1, v)); return this; },
      close() { d.want = 0; return this; },
      toggle() { d.want = d.want > 0.5 ? 0 : 1; return this; },
    };
  }
}

const STAIRS_COLOR = "#C9A27A";
export { roofGeometry };
