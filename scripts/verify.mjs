import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT_DIR = path.join(ROOT, 'docs', 'images', 'verify');
const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const FAST_MODE = process.argv.includes('--fast');
fs.mkdirSync(OUT_DIR, { recursive: true });
const USER_DATA = path.join(ROOT, 'node_modules', '.cache', 'chrome-profile');

const chrome = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-port=9333',
  `--user-data-dir=${USER_DATA}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--window-size=1280,860',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevTools() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json/list');
      const pages = await res.json();
      const page = pages.find((p) => p.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('Chrome DevTools failed to start');
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.failedRequests = [];
    this.glbStatus = null;
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.consoleErrors.push(msg.params.exceptionDetails?.text || 'Exception');
      } else if (msg.method === 'Network.responseReceived') {
        const { url, status } = msg.params.response;
        if (url.includes('ryujin.glb')) this.glbStatus = status;
        if (status >= 400) this.failedRequests.push(`${status} ${url}`);
      } else if (msg.method === 'Network.loadingFailed') {
        this.failedRequests.push(`FAILED ${msg.params.errorText}`);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async screenshot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const filePath = path.join(OUT_DIR, `${name}.png`);
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
    console.log('Saved:', filePath);
  }
  close() {
    this.ws.close();
  }
}

try {
  const wsUrl = await waitForDevTools();
  const cdp = new CDPClient(wsUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 860, deviceScaleFactor: 1, mobile: false,
  });

  // 1. Desktop Portrait (wait for __metazestaDebug + GLB loaded)
  await cdp.send('Page.navigate', { url: BASE_URL + '/' });
  for (let i = 0; i < 60; i++) {
    const okRes = await cdp.send('Runtime.evaluate', {
      expression: 'Boolean(window.__metazestaDebug)',
      returnByValue: true,
    });
    if (okRes.result?.value) break;
    await sleep(250);
  }
  await sleep(1600);
  await cdp.screenshot('shot1_desktop_portrait');

  if (FAST_MODE) {
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('.framing').click()` });
    await sleep(1400);
    await cdp.screenshot('shot2_desktop_full_figure_rest');

    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 430, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 7; i++) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + i * 20, y: 430, button: 'left' });
      await sleep(30);
    }
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 780, y: 430, button: 'left', clickCount: 1 });
    await sleep(500);
    await cdp.screenshot('shot_full_figure_3q');

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('.framing').click()` });
    await sleep(1400);
    await cdp.screenshot('shot_portrait_3q');

    console.log('ryujin.glb HTTP status:', cdp.glbStatus);
    console.log('Console errors:', JSON.stringify(cdp.consoleErrors));
    console.log('Failed requests:', JSON.stringify(cdp.failedRequests));
    cdp.close();
    chrome.kill();
    process.exit(0);
  }

  // 1b. Mouse Tracking Directional Assertions (Top, Bottom, Right, Left)
  const readRot = async () => {
    const res = await cdp.send('Runtime.evaluate', {
      expression: 'JSON.stringify(window.__metazestaDebug ? window.__metazestaDebug.getRotations() : null)',
      returnByValue: true,
    });
    return JSON.parse(res.result.value);
  };

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1160, y: 430 });
  await sleep(650);
  const rotRight = await readRot();

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 120, y: 430 });
  await sleep(650);
  const rotLeft = await readRot();

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 80 });
  await sleep(650);
  const rotTop = await readRot();
  await cdp.screenshot('shot_mouse_top');

  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 780 });
  await sleep(650);
  const rotBottom = await readRot();
  await cdp.screenshot('shot_mouse_bottom');

  // Return pointer to center before rest shots
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 430 });
  await sleep(750);

  console.log('ROTATIONS:', JSON.stringify({ rotTop, rotBottom, rotRight, rotLeft }));
  const trackingChecks = {
    topTiltsUp: rotTop && rotTop.headX < -0.10 && rotTop.bodyX < -0.02,
    bottomTiltsDown: rotBottom && rotBottom.headX > 0.10 && rotBottom.bodyX > 0.02,
    rightTurnsRight: rotRight && rotRight.headY > 0.02 && rotRight.bodyY > 0.05,
    leftTurnsLeft: rotLeft && rotLeft.headY < -0.15 && rotLeft.bodyY < -0.05,
  };
  console.log('TRACKING_CHECKS:', JSON.stringify(trackingChecks));
  if (!Object.values(trackingChecks).every(Boolean)) {
    throw new Error('Directional mouse tracking assertion failed: ' + JSON.stringify({ trackingChecks, rotTop, rotBottom, rotRight, rotLeft }));
  }

  // 2. Desktop Full Figure at rest
  await cdp.send('Runtime.evaluate', { expression: `document.querySelector('.framing').click()` });
  await sleep(1600);
  await cdp.screenshot('shot2_desktop_full_figure_rest');

  // 2b. Desktop Full Figure 3/4 rotated view (drag horizontally ~140px)
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 430, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 7; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + i * 20, y: 430, button: 'left' });
    await sleep(40);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 780, y: 430, button: 'left', clickCount: 1 });
  await sleep(600);
  await cdp.screenshot('shot_full_figure_3q');

  // Drag back to front
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 780, y: 430, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 7; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 780 - i * 20, y: 430, button: 'left' });
    await sleep(40);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 430, button: 'left', clickCount: 1 });
  await sleep(400);

  // 2c. High-detail close-up inspection of articulated hands & cyber-tabi feet
  await cdp.send('Runtime.evaluate', {
    expression: `window.__metazestaDebug.setCameraOverride([0.42, -0.64, 0.95], [0.24, -0.73, 0.06])`,
  });
  await sleep(300);
  await cdp.screenshot('shot_closeup_hands');

  await cdp.send('Runtime.evaluate', {
    expression: `window.__metazestaDebug.setCameraOverride([0.38, -1.36, 1.05], [0.0, -1.52, 0.04])`,
  });
  await sleep(300);
  await cdp.screenshot('shot_closeup_feet');

  await cdp.send('Runtime.evaluate', {
    expression: `window.__metazestaDebug.clearCameraOverride()`,
  });
  await sleep(250);

  // 3. Desktop Full Figure active laser scan (press S, wait 1.5s)
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
  await sleep(1550);
  await cdp.screenshot('shot3_desktop_full_figure_laser');

  // 4. Desktop Full Figure settled HUD (wait another 1.6s)
  await sleep(1650);
  await cdp.screenshot('shot4_desktop_full_figure_hud');

  // 4b. Rebrand copy assertions + scrolled Archive section screenshot
  const brandAuditRes = await cdp.send('Runtime.evaluate', {
    expression: `JSON.stringify({
      title: document.title,
      hasMetazestaTitle: document.title.includes('Metazesta'),
      hasRyujinText: document.body.innerText.includes('RYUJIN'),
      staleMatches: (document.body.innerText.match(/exuvia|ash veil/gi) || [])
    })`,
    returnByValue: true,
  });
  const brandAudit = JSON.parse(brandAuditRes.result.value);
  console.log('BRAND_AUDIT:', JSON.stringify(brandAudit));
  if (!brandAudit.hasMetazestaTitle || !brandAudit.hasRyujinText || brandAudit.staleMatches.length > 0) {
    throw new Error('Brand audit failed: ' + JSON.stringify(brandAudit));
  }

  await cdp.send('Runtime.evaluate', {
    expression: `document.getElementById('archive').scrollIntoView({ behavior: 'instant', block: 'start' })`,
  });
  await sleep(700);
  await cdp.screenshot('shot7_archive_section');

  // 5. Mobile 390x844 Portrait
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
  });
  await cdp.send('Page.navigate', { url: BASE_URL + '/' });
  await sleep(2000);
  const overflow = await cdp.send('Runtime.evaluate', {
    expression: `({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth })`,
    returnByValue: true,
  });
  await cdp.screenshot('shot5_mobile_portrait');

  // 6. Mobile 390x844 Full Figure
  await cdp.send('Page.navigate', { url: BASE_URL + '/?framing=full' });
  await sleep(2000);
  await cdp.screenshot('shot6_mobile_full_figure');

  console.log('ryujin.glb HTTP status:', cdp.glbStatus);
  console.log('Mobile overflow check:', JSON.stringify(overflow.result?.value));
  console.log('Console errors:', JSON.stringify(cdp.consoleErrors));
  console.log('Failed requests:', JSON.stringify(cdp.failedRequests));
  cdp.close();
} finally {
  chrome.kill();
}
