// The walking network in the outliner (its own section, "paths": the place the modes' order gives it): its walking points
// (the scene's, those on things, the places that are points of it), the spots and the places (by who has them: a name
// can be on several things; one made of points: its first point), each with its + to put a new one.
const placePick = (name, v, owner) => (v?.points?.length ? { kind: "place", name, owner, k: 0 } : { kind: "place", name });

export function groups(s) {
  const own = Object.keys(s.paths?.nodes || {}).map((name) => ({ name, on: null }));
  for (const it of s.layout || []) for (const name of Object.keys(it.nodes || {})) own.push({ name, on: it.name });
  for (const name of api.resolve(s).placeNodes) own.push({ name, on: null, place: true });
  const edges = s.paths?.edges || [];
  const nodes = own.map((n) => { const links = edges.filter((e) => e.includes(n.name)).length; return { icon: n.place ? "map-pin" : "dot", label: n.name, note: `${n.on ? `on ${n.on} · ` : ""}${links ? `${links} link${links > 1 ? "s" : ""}` : ":warning: no links"}`, sel: { kind: n.place ? "place" : "node", name: n.name } }; });
  const spots = Object.keys(s.spots || {}).map((name) => ({ icon: "armchair", label: name, sel: { kind: "spot", name } }));
  for (const it of s.layout || []) for (const name of Object.keys(it.spots || {})) spots.push({ icon: "armchair", label: name, note: `on ${it.name}`, sel: { kind: "spot", name } });
  const place = (name, v, owner, on) => { const n = v?.points?.length || 0; return { icon: "map-pin", label: name, note: [n ? `${n} point${n > 1 ? "s" : ""}` : "", on ? `on ${on}` : ""].filter(Boolean).join(" · "), sel: placePick(name, v, owner) }; };
  const places = Object.entries(s.places || {}).map(([name, v]) => place(name, v, null, null));
  (s.layout || []).forEach((it, i) => { for (const [name, v] of Object.entries(it.places || {})) places.push(place(name, v, i, it.name)); });
  const put = (what) => (ed) => { ed.select(null); ed.placeFrom(what); };
  return [
    { id: "nodes", label: "Walking points", rows: nodes, add: { label: "Walking point", tip: "Click where it goes", run: put("node") } },
    { id: "spots", label: "Spots", rows: spots, add: { label: "Spot", tip: "Where someone stays: click where it goes", run: put("spot") } },
    { id: "places", label: "Places", rows: places, add: { label: "Place", tip: "A named point (the app puts things there; it can be a walking point too): click where it goes", run: put("place") } },
  ];
}
export const note = (s) => { const g = groups(s); return `${g[0].rows.length} points · ${g[1].rows.length} spots · ${g[2].rows.length} places`; };

let api;
export const useApi = (ed) => { api = ed; };
