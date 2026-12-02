#!/usr/bin/env node
// Headless-browser smoke test for the mobile foyer route of the static Katheb tour demo.
//
//   node scripts/smoke_mobile_foyer.mjs        (or: make smoke)
//
// Starts a loopback-only static server for this checkout, opens /?q=mobile&view=foyer in
// headless Chromium with phone emulation and software WebGL, waits for the explicit
// scene-state signal published by main.js (<html data-scene-state="ready|error">) and then
// checks that the configured mobile GLB loaded, the foyer view is active and the renderer
// has drawn geometry. Any failed or non-2xx request, any request leaving the local origin,
// any console.error or uncaught page exception fails the run. Exit code 0 = pass, 1 = fail.
//
// Environment:
//   KATHEB_SMOKE_TIMEOUT_MS   time allowed for the scene to become ready (default 180000)
//   KATHEB_SMOKE_CHROMIUM     path of a Chromium/Chrome binary to launch instead of the
//                             Playwright-managed build (hosts where `playwright install` fails)
//   KATHEB_SMOKE_CDP_URL      attach to an already running Chrome with remote debugging
//                             (http://host:port) instead of launching a browser
//   KATHEB_SMOKE_VERBOSE=1    log every request, response and console message
//
// This is a local / CI-only check of the static demo. It does not deploy, publish or
// contact anything outside the loopback server it starts.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTE = '/?q=mobile&view=foyer';
const EXPECTED_QUALITY = 'mobile';
const EXPECTED_VIEW = 'foyer';
const EYE_HEIGHT = 1.6;                       // main.js EYE
const ARTIFACT_DIR = path.join(ROOT, 'smoke-artifacts');
const READY_TIMEOUT_MS = positiveInt(process.env.KATHEB_SMOKE_TIMEOUT_MS, 180_000);
const ERROR_GRACE_MS = 2_000;                 // collect follow-up errors before failing fast
const VERBOSE = process.env.KATHEB_SMOKE_VERBOSE === '1';
const DEVICE = devices['Pixel 7'];            // touch + Android UA + 412x915: main.js picks the phone HUD

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ktx2': 'image/ktx2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function positiveInt(value, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

// ---------------------------------------------------------------- static server (loopback only)
function startServer() {
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const parts = pathname.split('/').filter(Boolean);
    const file = path.resolve(ROOT, ...parts);
    const hidden = parts.some(p => p.startsWith('.')) || parts[0] === 'node_modules' || parts[0] === 'smoke-artifacts';
    if (!file.startsWith(ROOT + path.sep) || hidden) {
      res.writeHead(404).end();
      return;
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': 'no-store',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

// ---------------------------------------------------------------- browser
async function openBrowser() {
  const cdpUrl = process.env.KATHEB_SMOKE_CDP_URL;
  if (cdpUrl) {
    console.log(`attaching to Chrome over CDP at ${cdpUrl} (KATHEB_SMOKE_CDP_URL)`);
    return chromium.connectOverCDP(cdpUrl, { timeout: 30_000 });
  }
  const launch = {
    headless: true,
    timeout: 60_000,
    args: [
      '--use-angle=swiftshader',      // software WebGL 2: deterministic, no GPU needed
      '--enable-unsafe-swiftshader',  // Chrome >= 139 requires this for software WebGL
      '--ignore-gpu-blocklist',
      '--disable-dev-shm-usage',      // /dev/shm is small in containers and RAM-backed on WSL
    ],
  };
  if (process.env.KATHEB_SMOKE_CHROMIUM) {
    launch.executablePath = process.env.KATHEB_SMOKE_CHROMIUM;
    console.log(`launching ${launch.executablePath} (KATHEB_SMOKE_CHROMIUM)`);
  }
  return chromium.launch(launch);
}

// ---------------------------------------------------------------- test
async function main() {
  const t0 = Date.now();
  const views = readJson('views.json');
  const expectedGlb = views?.builds?.[EXPECTED_QUALITY];
  const foyer = views?.views?.[EXPECTED_VIEW];
  if (typeof expectedGlb !== 'string' || !foyer || !Array.isArray(foyer.pos)) {
    throw new Error(`views.json must declare builds.${EXPECTED_QUALITY} and views.${EXPECTED_VIEW}.pos`);
  }
  const expectedGlbBytes = fs.statSync(path.join(ROOT, expectedGlb)).size;

  const { server, base } = await startServer();
  const failures = [];
  const warnings = [];
  const requests = [];
  let glbResponse = null;
  let firstErrorAt = null;
  const noteFailure = message => { failures.push(message); firstErrorAt ??= Date.now(); };

  let browser;
  let context;
  try {
    browser = await openBrowser();
    context = await browser.newContext({ ...DEVICE, colorScheme: 'light', serviceWorkers: 'block' });
    context.setDefaultTimeout(READY_TIMEOUT_MS);
    const page = await context.newPage();

    page.on('console', msg => {
      const text = `[${msg.type()}] ${msg.text()}`;
      if (VERBOSE) console.log(`  console ${text}`);
      if (msg.type() === 'error') noteFailure(`console error: ${msg.text()}`);
      else if (msg.type() === 'warning') warnings.push(text);
    });
    page.on('pageerror', err => noteFailure(`uncaught page error: ${err.message}`));
    page.on('request', req => {
      const url = req.url();
      if (url.startsWith('data:') || url.startsWith('blob:')) return;   // decoder workers run from blob: URLs
      requests.push(url);
      if (VERBOSE) console.log(`  -> ${req.method()} ${url}`);
      if (!url.startsWith(base + '/')) noteFailure(`request left the local origin: ${url}`);
    });
    if (VERBOSE) page.on('requestfinished', req => console.log(`  finished ${req.url()}`));
    page.on('requestfailed', async req => {
      const url = req.url();
      if (url.startsWith('data:') || url.startsWith('blob:')) return;
      const errorText = req.failure()?.errorText ?? 'unknown error';
      // Chromium reports a fetch whose body was read through a ReadableStream (three.js FileLoader,
      // for progress) as net::ERR_ABORTED when the page closes the stream after consuming it. The
      // 2xx response was delivered; a truncated body would still fail the model-parse / ready checks.
      const response = await req.response().catch(() => null);
      if (errorText === 'net::ERR_ABORTED' && response?.ok()) {
        warnings.push(`stream closed by the page after HTTP ${response.status()}: ${url}`);
        return;
      }
      noteFailure(`request failed: ${url} (${errorText})`);
    });
    page.on('response', res => {
      const url = res.url();
      if (VERBOSE) console.log(`  <- ${res.status()} ${url}`);
      if (res.status() >= 400) noteFailure(`HTTP ${res.status()} for ${url}`);
      if (url === `${base}/${expectedGlb}`) glbResponse = { status: res.status(), length: res.headers()['content-length'] };
    });

    console.log(`GET ${base}${ROUTE}`);
    await page.goto(base + ROUTE, { waitUntil: 'domcontentloaded' });

    // Wait for the explicit scene-state signal; fail fast (after a short grace period) on the first error.
    const readyState = page.waitForFunction(
      () => {
        const s = document.documentElement.dataset.sceneState;
        return s === 'ready' || s === 'error' ? s : null;
      },
      null,
      { polling: 250, timeout: READY_TIMEOUT_MS },
    ).then(handle => handle.jsonValue());
    readyState.catch(() => {});   // the race below still observes the rejection; this only marks it handled
    const errorSeen = new Promise(resolve => {
      const poll = setInterval(() => { if (firstErrorAt && Date.now() - firstErrorAt >= ERROR_GRACE_MS) { clearInterval(poll); resolve('error-seen'); } }, 100);
      poll.unref();
      const stop = () => clearInterval(poll);
      readyState.then(stop, stop);
    });
    let state;
    try {
      state = await Promise.race([readyState, errorSeen]);
    } catch (err) {
      const loadText = await page.locator('#loadtxt').textContent().catch(() => '(unavailable)');
      noteFailure(`scene did not reach ready within ${READY_TIMEOUT_MS} ms (${err.message.split('\n')[0]}); loader says: ${loadText}`);
      state = 'timeout';
    }
    const readyAfterMs = Date.now() - t0;

    if (state === 'error') {
      const detail = await page.evaluate(() => ({ error: window.__loadError, loadText: document.getElementById('loadtxt')?.textContent })).catch(() => ({}));
      noteFailure(`scene reported error: ${detail.error ?? 'unknown'} (loader says: ${detail.loadText ?? 'n/a'})`);
    }

    let facts = null;
    if (state === 'ready') {
      // Let the render loop draw at least one more frame after the ready signal, then read the hooks main.js exposes.
      facts = await page.evaluate(async () => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = window.__renderer;
        let meshes = 0;
        window.__scene.traverse(o => { if (o.isMesh) meshes++; });
        const cam = window.__cam.position;
        return {
          readyFlag: window.__ready === true,
          quality: document.body.dataset.quality,
          phoneUi: document.body.classList.contains('phone'),
          glb: window.__loadStats?.glb,
          glbBytes: window.__loadStats?.bytes,
          readySeconds: window.__loadStats?.ready_s,
          loadingHidden: document.getElementById('loading').style.display === 'none',
          camera: [cam.x, cam.y, cam.z],
          frame: r.info.render.frame,
          calls: r.info.render.calls,
          triangles: r.info.render.triangles,
          meshes,
          textures: window.__texStats(),
          device: window.__device,
        };
      });

      const near = (a, b) => Math.abs(a - b) < 1e-3;
      if (!facts.readyFlag) noteFailure('window.__ready is not true after the ready signal');
      if (facts.quality !== EXPECTED_QUALITY) noteFailure(`quality is ${facts.quality}, expected ${EXPECTED_QUALITY}`);
      if (!facts.phoneUi) noteFailure('phone emulation did not produce the phone HUD (body.phone missing)');
      if (facts.glb !== expectedGlb) noteFailure(`loaded ${facts.glb}, expected the ${EXPECTED_QUALITY} build ${expectedGlb}`);
      if (!glbResponse) noteFailure(`no response observed for ${expectedGlb}`);
      else if (glbResponse.status !== 200 || Number(glbResponse.length) !== expectedGlbBytes) noteFailure(`unexpected GLB response: HTTP ${glbResponse.status}, ${glbResponse.length} bytes (file is ${expectedGlbBytes})`);
      if (!facts.loadingHidden) noteFailure('loading overlay is still visible after ready');
      if (!(near(facts.camera[0], foyer.pos[0]) && near(facts.camera[1], EYE_HEIGHT) && near(facts.camera[2], -foyer.pos[1]))) {
        noteFailure(`camera at (${facts.camera.map(v => v.toFixed(3)).join(', ')}) is not the ${EXPECTED_VIEW} view (${foyer.pos[0]}, ${EYE_HEIGHT}, ${-foyer.pos[1]})`);
      }
      if (!(facts.frame > 0 && facts.calls > 0 && facts.triangles > 0)) noteFailure(`renderer drew nothing: frame ${facts.frame}, calls ${facts.calls}, triangles ${facts.triangles}`);
      if (!(facts.meshes > 0)) noteFailure('scene contains no meshes');
      if (!(facts.textures?.textures > 0)) noteFailure('no textures were uploaded');

      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
      await page.screenshot({ path: path.join(ARTIFACT_DIR, 'mobile-foyer.png') }).catch(err => warnings.push(`screenshot failed: ${err.message}`));
    }

    const report = { route: ROUTE, base, state, readyAfterMs, facts, glbResponse, requestCount: requests.length, failures, warnings };
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'mobile-foyer.json'), JSON.stringify(report, null, 2) + '\n');

    if (failures.length) {
      for (const f of failures) console.error(`FAIL: ${f}`);
      console.error(`FAIL ${ROUTE} (${failures.length} problem${failures.length === 1 ? '' : 's'}, report in smoke-artifacts/mobile-foyer.json)`);
      return 1;
    }
    console.log(`PASS scene ready after ${(readyAfterMs / 1000).toFixed(1)} s (in-page ${facts.readySeconds} s)`);
    console.log(`PASS ${EXPECTED_QUALITY} build ${facts.glb} (${(expectedGlbBytes / 1e6).toFixed(1)} MB, HTTP ${glbResponse.status})`);
    console.log(`PASS ${EXPECTED_VIEW} view camera (${facts.camera.map(v => v.toFixed(3)).join(', ')}), phone HUD`);
    console.log(`PASS rendered frame ${facts.frame}: ${facts.calls} draw calls, ${facts.triangles} triangles, ${facts.meshes} meshes, ${facts.textures.textures} textures (${facts.textures.compressed} compressed, ~${facts.textures.gpu_mb_estimate} MB)`);
    console.log(`PASS ${requests.length} requests, all 2xx from ${base}, none failed`);
    console.log(`PASS console: 0 errors, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`);
    for (const w of warnings) console.log(`  ${w}`);
    console.log(`artifacts: smoke-artifacts/mobile-foyer.png, smoke-artifacts/mobile-foyer.json`);
    return 0;
  } finally {
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});   // on a CDP attach this only disconnects
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(() => resolve()));
  }
}

const watchdog = setTimeout(() => {
  console.error(`FAIL: smoke test hard limit reached (${READY_TIMEOUT_MS * 2 + 120_000} ms)`);
  process.exit(1);
}, READY_TIMEOUT_MS * 2 + 120_000);

main().then(code => { clearTimeout(watchdog); process.exitCode = code; },
  err => { clearTimeout(watchdog); console.error(`FAIL: ${err?.stack || err}`); process.exitCode = 1; });
