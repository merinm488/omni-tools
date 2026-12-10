import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { listToolPaths } from './tool-paths.mjs';

const app = new URL('./', import.meta.url);
const root = new URL('../', app);
const dist = new URL('dist/', root);
const args = process.argv.slice(2);
const compact = args.includes('--omit-unused-onnx-fallback');
const signIn = args.includes('--enable-sign-in');
if (args.length !== Number(compact) + Number(signIn)) {
  throw new Error('Usage: node holm/build.mjs [--omit-unused-onnx-fallback] [--enable-sign-in]');
}
const output = signIn ? new URL('holm-sign-in/', root) : new URL('web/', app);
const staging = signIn ? new URL('holm-sign-in.staging/', root) : new URL('web.staging/', app);
const stagedWeb = signIn ? new URL('web/', staging) : staging;

execFileSync('npm', ['run', 'build'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_HOLM_SIGN_IN: String(signIn) }
});
await rm(staging, { recursive: true, force: true });
try {
  await cp(dist, stagedWeb, { recursive: true });
  if (compact) await omitUnusedOnnxFallback();
  await copyFile(new URL('LICENSE', root), new URL('omnitools-license.txt', stagedWeb));
  if (signIn) {
    await mkdir(new URL('api/', staging));
    const source = await readFile(new URL('session.mjs', app), 'utf8');
    const handler = source.replace('export function createHandler(', 'function createHandler(');
    if (handler === source) throw new Error('Expected the exported session handler factory');
    const paths = await listToolPaths(new URL('src/pages/tools/', root));
    await writeFile(new URL('api/main.js', staging), handler +
      '\nconst handler = createHandler(' + JSON.stringify(paths) + ');\n' +
      'export default { fetch(request, env) { return handler.fetch(request, env); } };\n');
    await copyFile(new URL('holm.json', app), new URL('holm.json', staging));
  }
  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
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
  const assets = new URL('assets/', stagedWeb);
  const binaries = (await readdir(assets)).filter((file) =>
    /^ort-wasm-simd-threaded\.jsep-[\w-]+\.wasm$/.test(file)
  );
  if (binaries.length !== 1) throw new Error('Unexpected ONNX assets; recheck compact packaging');
  await rm(new URL(binaries[0], assets));
  console.log(`Omitted unused ONNX fallback: ${binaries[0]}`);
}
