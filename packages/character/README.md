# Characters

A plugin of the Cat engine: people and animals. Their rig (bones, springs, two-bone IK, feet on the ground), poses and
moves (a skeleton's channels, keys and curves), walking their routes, 3D models (glTF), the wardrobe.

The core asks its `people` service where it needs someone: the people living in a scene (`locals`), the cast, the
editor's view, `world.character`. Off in a project (`engine.config.json` "plugins"), the people in a scene stay in
its file and aren't drawn; `world.character` says it needs this plugin.

Its files import `three` and each other; what they use of the engine comes in its api (`lib/engine.js`), handed
over by the engine before they load. See [docs/plugins.md](../../docs/plugins.md).
