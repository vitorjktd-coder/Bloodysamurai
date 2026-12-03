import { createRequire } from 'node:module';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

const CAPTURE_URL = process.env.CAPTURE_URL;
const CAPTURE_DIR = process.env.CAPTURE_DIR;
const READY_TIMEOUT = positiveInt(process.env.CAPTURE_READY_TIMEOUT_MS, 60000);
const SETTLE_MS = positiveInt(process.env.CAPTURE_SETTLE_MS, 1200);
const MIN_BYTES = positiveInt(process.env.CAPTURE_MIN_BYTES, 12000);
const AUTO_START = process.env.CAPTURE_AUTO_START === '1';
const STRICT = process.env.CAPTURE_STRICT === '1';

let browser;
let exitCode = 0;
const marks = new Map();

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

function defect(message, cause) {
  const error = new Error(message);
  error.exitCode = 1;
  if (cause) error.cause = cause;
  return error;
}

function transient(message, cause) {
  const error = new Error(message);
  error.exitCode = 75;
  if (cause) error.cause = cause;
  return error;
}

function begin(label) {
  marks.set(label, performance.now());
}

function end(label) {
  const started = marks.get(label);
  if (started === undefined) return;
  marks.delete(label);
  console.log(`[capture] ${label}: ${Math.round(performance.now() - started)} ms`);
}

function parseViewport(value, fallback, name) {
  if (!value) return fallback;
  const match = /^(\d+)x(\d+)$/.exec(value.trim());
  if (!match) throw defect(`${name} viewport must be WIDTHxHEIGHT, got "${value}"`);
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 200 || height < 200) throw defect(`${name} viewport is too small: ${value}`);
  return { width, height };
}

async function validateScreenshot(file, buffer, target) {
  const info = await stat(file).catch(error => {
    throw defect(`missing screenshot ${file}`, error);
  });
  if (!info.isFile() || info.size < MIN_BYTES) {
    throw defect(`screenshot ${file} is too small (${info.size} bytes); page likely rendered blank`);
  }
  const data = buffer?.length ? buffer : await readFile(file);
  if (data.length < 24 || data[0] !== 0x89 || data.toString('ascii', 1, 4) !== 'PNG') {
    throw defect(`screenshot ${file} is not a valid PNG`);
  }
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (width < 200 || height < 200) {
    throw defect(`screenshot ${file} has an invalid size ${width}x${height}`);
  }
  if (width !== target.viewport.width || height !== target.viewport.height) {
    console.warn(`[capture] ${target.name}: screenshot ${width}x${height} differs from requested ${target.viewport.width}x${target.viewport.height}`);
  }
  console.log(`[capture] ${target.name}: wrote ${file} (${width}x${height}, ${info.size} bytes)`);
}

const startedAt = performance.now();

try {
  if (!CAPTURE_URL || !CAPTURE_DIR) {
    throw defect('Set CAPTURE_URL and CAPTURE_DIR.');
  }

  let parsed;
  try {
    parsed = new URL(CAPTURE_URL);
  } catch (error) {
    throw defect(`CAPTURE_URL is not a valid URL: ${CAPTURE_URL}`, error);
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw defect(`CAPTURE_URL must use http or https: ${CAPTURE_URL}`);
  }

  begin('create capture directory');
  await mkdir(CAPTURE_DIR, { recursive: true }).catch(error => {
    throw defect(`cannot create CAPTURE_DIR ${CAPTURE_DIR}`, error);
  });
  end('create capture directory');

  const desktop = {
    name: 'desktop',
    mobile: false,
    viewport: parseViewport(process.env.CAPTURE_DESKTOP_VIEWPORT, { width: 1440, height: 900 }, 'desktop')
  };
  const mobile = {
    name: 'mobile',
    mobile: true,
    viewport: parseViewport(process.env.CAPTURE_MOBILE_VIEWPORT, { width: 844, height: 390 }, 'mobile')
  };

  const runtime = join(process.env.HOME || '/home/runner', '.local/share/omgithub-playwright');
  const require = createRequire(join(runtime, 'package.json'));
  const { chromium } = require('playwright');

  try {
    const captures = require(join(runtime, 'wip-screenshots.cjs'));
    captures.instrument({ chromium });
  } catch (error) {
    console.warn(`[capture] WIP screenshot instrumentation unavailable: ${error.message}`);
  }

  let config;
  try {
    config = JSON.parse(await readFile(join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'));
  } catch (error) {
    throw defect('cannot read the browser launch configuration', error);
  }
  if (process.platform === 'linux' && !process.env.DISPLAY) {
    try {
      process.env.DISPLAY = `:${(await readFile(join(runtime, 'display'), 'utf8')).trim()}`;
    } catch {
      process.env.DISPLAY ||= ':0';
    }
  }

  begin('launch browser');
  browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 45000 }).catch(error => {
    throw transient('browser launch failed', error);
  });
  end('launch browser');

  for (const target of [desktop, mobile]) {
    console.log(`[capture] ${target.name}: opening ${CAPTURE_URL} at ${target.viewport.width}x${target.viewport.height}`);
    let context;
    let page;
    try {
      context = await browser.newContext({
        viewport: target.viewport,
        screen: target.viewport,
        deviceScaleFactor: 1,
        isMobile: target.mobile,
        hasTouch: target.mobile,
        colorScheme: 'dark'
      }).catch(error => {
        throw transient(`cannot create ${target.name} browser context`, error);
      });

      page = await context.newPage().catch(error => {
        throw transient(`cannot create ${target.name} page`, error);
      });
      page.setDefaultTimeout(45000);
      page.setDefaultNavigationTimeout(60000);

      const pageErrors = [];
      const consoleErrors = [];
      const failedResponses = [];
      page.on('pageerror', error => {
        pageErrors.push(error.message);
        console.error(`[capture] ${target.name}: page error: ${error.message}`);
      });
      page.on('console', message => {
        if (message.type() === 'error') {
          consoleErrors.push(message.text());
          console.error(`[capture] ${target.name}: console error: ${message.text()}`);
        }
      });
      page.on('response', response => {
        try {
          const url = new URL(response.url());
          if (url.origin === parsed.origin && response.status() >= 400) {
            failedResponses.push(`HTTP ${response.status()}: ${url.pathname}`);
          }
        } catch {
          /* ignore malformed response URLs */
        }
      });

      begin(`${target.name}: navigate`);
      let response;
      try {
        response = await page.goto(CAPTURE_URL, { waitUntil: 'load', timeout: 60000 });
      } catch (error) {
        throw transient(`navigation to ${CAPTURE_URL} failed`, error);
      }
      end(`${target.name}: navigate`);

      if (!response) throw transient(`navigation to ${CAPTURE_URL} returned no response`);
      if (!response.ok()) {
        const status = response.status();
        if ([408, 429, 500, 502, 503, 504].includes(status)) {
          throw transient(`preview returned HTTP ${status}`);
        }
        throw defect(`preview returned HTTP ${status}`);
      }

      begin(`${target.name}: wait for rendered content`);
      try {
        await page.waitForFunction(() => {
          const canvas = document.getElementById('game-canvas') || document.querySelector('canvas');
          if (!canvas || canvas.width < 16 || canvas.height < 16) return false;
          const game = window.__IRONVEIL__ && window.__IRONVEIL__.game;
          const isGamePage = !!document.getElementById('game-canvas');
          if (isGamePage) {
            if (!game) return false;
            const loading = document.getElementById('loading-screen');
            if (game.state === 'boot' || (loading && !loading.classList.contains('hidden'))) return false;
            return game.state === 'menu' || game.state === 'mission' || game.state === 'debrief';
          }
          if (game) {
            const loading = document.getElementById('loading-screen');
            if (game.state === 'boot' || (loading && !loading.classList.contains('hidden'))) return false;
            return game.state === 'menu' || game.state === 'mission' || game.state === 'debrief';
          }
          return document.readyState === 'complete' && document.body.innerText.trim().length > 0;
        }, null, { timeout: READY_TIMEOUT, polling: 100 });
      } catch (error) {
        if (error.name === 'TimeoutError') {
          throw defect(`rendered content did not appear within ${READY_TIMEOUT} ms`);
        }
        throw transient('browser failed while waiting for rendered content', error);
      }
      end(`${target.name}: wait for rendered content`);

      begin(`${target.name}: settle`);
      await page.evaluate(() => document.fonts?.ready ?? Promise.resolve()).catch(() => {});
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(error => {
        throw transient('browser failed while waiting for animation frames', error);
      });

      if (AUTO_START) {
        await page.evaluate(async () => {
          const api = window.__IRONVEIL__;
          const game = api && api.game;
          if (game && game.state === 'menu') {
            await game.startMission(game.selectedMission || 'm1');
            game.introTimer = 0;
          }
        }).catch(error => {
          throw defect('auto-start could not enter a mission', error);
        });
        await page.waitForFunction(() => {
          const game = window.__IRONVEIL__ && window.__IRONVEIL__.game;
          return !!game && game.state === 'mission';
        }, null, { timeout: READY_TIMEOUT, polling: 100 }).catch(error => {
          if (error.name === 'TimeoutError') throw defect(`mission auto-start did not complete within ${READY_TIMEOUT} ms`);
          throw transient('browser failed during mission auto-start', error);
        });
      }

      await page.waitForTimeout(SETTLE_MS);
      end(`${target.name}: settle`);

      if (pageErrors.length) {
        throw defect(`${target.name} page reported errors: ${pageErrors.join('; ')}`);
      }
      if (failedResponses.length) {
        throw defect(`${target.name} page had failed asset responses: ${failedResponses.join('; ')}`);
      }
      if (STRICT && consoleErrors.length) {
        throw defect(`${target.name} console reported errors: ${consoleErrors.join('; ')}`);
      }

      const screenshotPath = join(CAPTURE_DIR, `final-${target.name}.png`);
      begin(`${target.name}: screenshot`);
      let buffer;
      try {
        buffer = await page.screenshot({ path: screenshotPath, type: 'png', timeout: 45000 });
      } catch (error) {
        if (error.name === 'TimeoutError') throw transient(`${target.name} screenshot timed out`, error);
        if (!browser.isConnected()) throw transient(`${target.name} browser disconnected during screenshot`, error);
        throw defect(`${target.name} screenshot failed`, error);
      }
      end(`${target.name}: screenshot`);

      begin(`${target.name}: validate screenshot`);
      await validateScreenshot(screenshotPath, buffer, target);
      end(`${target.name}: validate screenshot`);
    } finally {
      if (page) await page.close().catch(error => console.error(`[capture] ${target.name}: page close failed: ${error.message}`));
      if (context) await context.close().catch(error => console.error(`[capture] ${target.name}: context close failed: ${error.message}`));
    }
  }

  console.log(`[capture] all views captured in ${Math.round(performance.now() - startedAt)} ms`);
} catch (error) {
  exitCode = error.exitCode || 1;
  console.error(`[capture] FAILED (exit ${exitCode}): ${error.message}`);
  if (error.cause) console.error(error.cause);
} finally {
  if (browser) {
    begin('close browser');
    try {
      await browser.close();
      end('close browser');
    } catch (error) {
      end('close browser');
      console.error(`[capture] browser close failed: ${error.message}`);
      if (!exitCode) exitCode = 75;
    }
  }
  console.log(`[capture] total: ${Math.round(performance.now() - startedAt)} ms`);
}

if (exitCode) process.exitCode = exitCode;
