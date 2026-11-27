import { access, copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendorRoot = path.resolve(appRoot, "..");
const targetRoot = path.resolve(
  vendorRoot,
  "knife4j",
  "knife4j-openapi3-ui",
  "src",
  "main",
  "resources"
);
const expectedSuffix = [
  "knife4j-4.4.0",
  "knife4j",
  "knife4j-openapi3-ui",
  "src",
  "main",
  "resources"
].join(path.sep);
const distRoot = path.join(appRoot, "dist");
const distIndex = path.join(distRoot, "index.html");
const distWebjars = path.join(distRoot, "webjars");
const targetWebjars = path.join(targetRoot, "webjars");
const targetDoc = path.join(targetRoot, "doc.html");

if (!targetRoot.endsWith(expectedSuffix)) {
  throw new Error(`Refusing to publish to an unexpected directory: ${targetRoot}`);
}

await access(distIndex);
await access(distWebjars);

await rm(targetWebjars, { recursive: true, force: true });
await mkdir(targetRoot, { recursive: true });
await cp(distWebjars, targetWebjars, { recursive: true });
await rm(targetDoc, { force: true });
await copyFile(distIndex, targetDoc);

const html = await readFile(targetDoc, "utf8");
if (!html.includes("webjars/assets/")) {
  throw new Error("The generated doc.html does not reference Vite webjar assets");
}

const buildMarker = {
  generatedAt: new Date().toISOString(),
  source: "knife4j-vue-next"
};
const buildMetaRoot = path.join(targetRoot, "..", "build-meta");
await mkdir(buildMetaRoot, { recursive: true });
await writeFile(
  path.join(buildMetaRoot, "knife4j-ui-build.json"),
  `${JSON.stringify(buildMarker, null, 2)}\n`,
  "utf8"
);

console.log(`Published ${targetDoc}`);
console.log(`Published assets to ${targetWebjars}`);
