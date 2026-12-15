// Rebuilds the no-WebGL fallbacks of the 3D cabinet from assets/media/cabinet-v3.glb:
//   assets/media/cabinet-plain.glb        the same model without meshopt compression
//   assets/media/cabinet-turn/pL-NN.webp  48 turns x 3 heights, rendered by the site's own viewer
//   assets/media/cabinet-turn/poster.webp 2400x1440 default view
// Usage (from the repo root, needs playwright and @gltf-transform/cli):
//   NODE_PATH=$(npm root -g) node tools/render-cabinet-fallbacks.mjs [model.glb]
// Software WebGL is enough (swiftshader). Frames are 1200x720 with a transparent background.
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright'); // CommonJS lookup honours NODE_PATH
import {createServer} from 'node:http';
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {execSync} from 'node:child_process';
import {extname, join, normalize} from 'node:path';

const root = process.cwd();
const model = process.argv[2] || 'assets/media/cabinet-v3.glb';
const out = join(root, 'assets/media/cabinet-turn');
mkdirSync(out, {recursive: true});

execSync(`npx --yes @gltf-transform/cli copy ${model} assets/media/cabinet-plain.glb`, {stdio: 'inherit'});

const types = {'.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.css': 'text/css'};
const harness = `<!doctype html><meta charset=utf-8><body style="margin:0;background:#0e0e10">
<figure id="f"><div class="cab3d-stage" style="position:relative;width:1200px;height:720px"></div></figure>`;
const srv = createServer((q, r) => {
  const p = normalize(decodeURIComponent(q.url.split('?')[0]));
  if (p === '/harness.html') { r.setHeader('content-type', 'text/html'); return r.end(harness); }
  const f = join(root, p);
  if (!existsSync(f) || !f.startsWith(root)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[extname(f)] || 'application/octet-stream');
  r.end(readFileSync(f));
}).listen(0);
const port = srv.address().port;

const browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1200, height: 720}, deviceScaleFactor: 1});
await page.goto(`http://localhost:${port}/harness.html`);
await page.evaluate(async (src) => {
  const m = await import('/assets/js/cabinet-viewer.js');
  const f = document.getElementById('f');
  const v = await m.mount(f, src, {});
  v.controls.autoRotate = false; v.controls.enableDamping = false;
  window.__v = v;
}, '/' + model);

// Same default direction as the viewer: (0.62, 0.34, 1), then turn around the cabinet.
const LEVELS = [5, 16.1, 30];        // camera heights in degrees above the floor
const FRAMES = 48;
async function frame(level, i, scale) {
  return page.evaluate(([elev, az, scale]) => {
    const {renderer, scene, camera, controls} = window.__v;
    const t = controls.target, d = camera.position.distanceTo(t);
    const e = elev * Math.PI / 180;
    camera.position.set(t.x + d * Math.cos(e) * Math.sin(az), t.y + d * Math.sin(e), t.z + d * Math.cos(e) * Math.cos(az));
    camera.lookAt(t);
    renderer.setPixelRatio(scale); renderer.setSize(1200, 720, false);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }, [level, i, scale]);
}
// distance of the default view is kept as the viewer set it
const az0 = Math.atan2(0.62, 1);
for (let l = 0; l < LEVELS.length; l++) {
  for (let i = 0; i < FRAMES; i++) {
    const png = await frame(LEVELS[l], az0 + 2 * Math.PI * i / FRAMES, 1);
    writeFileSync('/tmp/turn-frame.png', Buffer.from(png.split(',')[1], 'base64'));
    execSync(`ffmpeg -y -loglevel error -i /tmp/turn-frame.png -c:v libwebp -quality 78 ${out}/p${l}-${String(i).padStart(2, '0')}.webp`);
  }
}
const big = await frame(LEVELS[1], az0, 2);
writeFileSync('/tmp/turn-frame.png', Buffer.from(big.split(',')[1], 'base64'));
execSync(`ffmpeg -y -loglevel error -i /tmp/turn-frame.png -c:v libwebp -quality 82 ${out}/poster.webp`);
await browser.close(); srv.close();
console.log('done');
