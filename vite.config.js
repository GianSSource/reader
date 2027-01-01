import { svelte } from "@sveltejs/vite-plugin-svelte";
import { copyFileSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const dir = "public/ocr/";
mkdirSync(dir, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
])
  copyFileSync("node_modules/" + file, dir + file.split("/").pop());
for (const lang of ["spa", "eng"]) {
  const name = lang + ".traineddata";
  writeFileSync(
    dir + name,
    gunzipSync(
      readFileSync(
        "node_modules/@tesseract.js-data/" +
          lang +
          "/4.0.0_best_int/" +
          name +
          ".gz",
      ),
    ),
  );
}
// ONNX references a fallback URL even when the worker sets wasmBinary.
// Yachay reads that binary through model_file only for installed modules.
const optionalRuntime = {
  name: "yachay-optional-onnx",
  enforce: "post",
  generateBundle(_, bundle) {
    for (const path of Object.keys(bundle)) {
      if (/^assets\/ort-wasm-simd-threaded\.jsep-[^/]+\.wasm$/.test(path)) delete bundle[path];
    }
  },
};
export default { plugins: [svelte(), optionalRuntime] };
