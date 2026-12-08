// Copies the exact three.js build the page uses into public/vendor (served with a long cache).
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/vendor", { recursive: true });
cpSync("node_modules/three/build/three.module.min.js", "public/vendor/three.module.min.js");
cpSync("node_modules/three/examples/jsm/environments/RoomEnvironment.js", "public/vendor/RoomEnvironment.js");
console.log("vendored three", JSON.parse(await (await import("node:fs/promises")).readFile("node_modules/three/package.json", "utf8")).version);
