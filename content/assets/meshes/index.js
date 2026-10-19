// Shared meshes: shapes made in the asset workshop's mesh editor that several assets use (a part with mesh: "@leaf"
// → leaf.json here). One .json file each, plain data (kind lathe, extrude or poly: engine/core/mesh.js). A mesh that only
// one asset uses lives in that asset's file instead (its meshes: { … }). 📤 Share in the workshop moves one here.
// Guide: engine/content/assets/README.md

export const MESH_LIST = [
];
export const MESHES = Object.fromEntries(MESH_LIST.map((m) => [m.id, m]));
