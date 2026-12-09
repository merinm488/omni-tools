import { execFileSync } from 'node:child_process';
import { copyFile, cp, readFile, readdir, rename, rm } from 'node:fs/promises';

const app = new URL('./', import.meta.url);
const root = new URL('../', app);
const dist = new URL('dist/', root);
const web = new URL('web/', app);
const staging = new URL('web.staging/', app);
const args = process.argv.slice(2);
const compact = args[0] === '--omit-unused-onnx-fallback';
if (args.length !== (compact ? 1 : 0)) {
  throw new Error('Usage: node holm/build.mjs [--omit-unused-onnx-fallback]');
}

execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
await rm(staging, { recursive: true, force: true });
try {
  await cp(dist, staging, { recursive: true });
  if (compact) await omitUnusedOnnxFallback();
  await copyFile(new URL('LICENSE', root), new URL('omnitools-license.txt', staging));
  await rm(web, { recursive: true, force: true });
  await rename(staging, web);
} finally {
  await rm(staging, { recursive: true, force: true });
}

async function omitUnusedOnnxFallback() {
  // This version of IMG.LY always supplies both ONNX runtime URLs itself,
  // including for WebGPU; Vite emits ONNX's default JSEP binary anyway.
  const versions = { '@imgly/background-removal': '1.7.0', 'onnxruntime-web': '1.21.0' };
  for (const [name, version] of Object.entries(versions)) {
    const { version: installed } = JSON.parse(await readFile(new URL(
      `node_modules/${name}/package.json`, root
    ), 'utf8'));
    if (installed !== version) {
      throw new Error(`Recheck ONNX fallback before compact packaging: ${name} is ${installed}`);
    }
  }
  const assets = new URL('assets/', staging);
  const binaries = (await readdir(assets)).filter((file) =>
    /^ort-wasm-simd-threaded\.jsep-[\w-]+\.wasm$/.test(file)
  );
  if (binaries.length !== 1) throw new Error('Unexpected ONNX assets; recheck compact packaging');
  await rm(new URL(binaries[0], assets));
  console.log(`Omitted unused ONNX fallback: ${binaries[0]}`);
}
