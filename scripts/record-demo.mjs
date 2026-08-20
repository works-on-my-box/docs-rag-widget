// Dev-only: records demo.gif for the README (Playwright video -> ffmpeg palette GIF).
// Not needed to run or deploy the widget.
//
//   OPENAI_API_KEY=... npm run record-demo
//
// Requires Playwright (local devDependency or global install) and ffmpeg (or FFMPEG=/path/to/ffmpeg).
// Starts its own server on PORT 3456 with the current environment, so set OPENAI_* first if
// you want generated answers instead of demo mode.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(ROOT, '.tmp');
const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;
const WIDTH = 1000, HEIGHT = 780;
const MAX_SECONDS = 18;   // keep the GIF under 20 s (sped up uniformly if the take is longer)
const FPS = 10;
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const QUESTIONS = ['How do refunds work?', 'How do I verify webhook signatures?'];

function loadPlaywright() {
  try { return require('playwright'); } catch {}
  const globalRoot = execFileSync('npm', ['root', '-g']).toString().trim();
  return require(path.join(globalRoot, 'playwright'));
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

execFileSync(process.execPath, [path.join(ROOT, 'server/build-docs.js')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(ROOT, 'server/build-index.js')], { stdio: 'inherit' });
const server = spawn(process.execPath, [path.join(ROOT, 'server/server.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'inherit' });

try {
  await waitForServer();
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    recordVideo: { dir: TMP, size: { width: WIDTH, height: HEIGHT } },
  });
  const page = await context.newPage();
  const started = Date.now();

  await page.goto(`${BASE}/`);
  await page.waitForTimeout(1300);
  await page.locator('.fab').click(); // Playwright selectors pierce the widget's shadow DOM
  await page.waitForTimeout(900);

  let answered = 0;
  for (const q of QUESTIONS) {
    const input = page.locator('textarea');
    await input.pressSequentially(q, { delay: 35 });
    await page.waitForTimeout(250);
    await input.press('Enter');
    answered++;
    await page.waitForFunction(
      (n) => document.getElementById('docs-rag-widget').shadowRoot.querySelectorAll('.msg.bot .src').length >= n,
      answered, { timeout: 120_000 });
    await page.waitForTimeout(q === QUESTIONS.at(-1) ? 3500 : 2800);
  }
  await page.screenshot({ path: path.join(TMP, 'final.png') });
  const seconds = (Date.now() - started) / 1000;
  const video = page.video();
  await context.close();
  await browser.close();
  const webm = await video.path();

  const speed = Math.max(1, seconds / MAX_SECONDS);
  const out = path.join(ROOT, 'demo.gif');
  const filters = [
    `setpts=PTS/${speed.toFixed(3)}`,
    `fps=${FPS}`,
    `scale=${WIDTH}:-1:flags=lanczos`,
    'split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
  ].join(',');
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-vf', filters, '-loop', '0', out], { stdio: 'inherit' });
  const mb = fs.statSync(out).size / 1024 / 1024;
  console.log(`demo.gif: ${mb.toFixed(2)} MB, take ${seconds.toFixed(1)}s -> ${(seconds / speed).toFixed(1)}s at ${FPS} fps`);
} finally {
  server.kill();
}
