// The editor, started from Node instead of npm: what `cat-engine editor` runs (in your project's folder).
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const server = await createServer({ configFile: fileURLToPath(new URL("vite.config.js", import.meta.url)) });
await server.listen();
server.printUrls();
