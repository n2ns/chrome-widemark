// Captures the Chrome Web Store screenshots and the README image from the real extension.
//
// Loads build/ into a throwaway Chromium profile, fills it with sample bookmarks, drives the panel
// over the DevTools protocol, and frames each capture with a headline. The sample sites are opened
// once so that Chrome has their icons; this needs network access.
//
// CHROME_PATH must point to a Chromium or Chrome for Testing binary: branded Chrome ignores
// --load-extension.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

type Bookmark = [title: string, url: string];
interface Folder {
  title: string;
  color?: string;
  icon?: string;
  items: Bookmark[];
}
interface Shot {
  name: string;
  title: string;
  text: string;
  background: string;
  ink: string;
  panels: string[];
}
interface CdpMessage {
  id?: number;
  method?: string;
  sessionId?: string;
  result?: Record<string, unknown>;
  error?: { message: string };
}
interface EvaluateResult {
  result: { value?: unknown };
  exceptionDetails?: { text: string; exception?: { description?: string } };
}

const rootDir = path.resolve(import.meta.dirname, '..');
const buildDir = path.join(rootDir, 'build');
const outDir = path.join(rootDir, 'store-assets');
const chromePath = process.env.CHROME_PATH;
const PANEL = { width: 380, height: 600 };

const FOLDERS: Folder[] = [
  {
    title: 'Dev',
    color: '#3b82f6',
    icon: 'code',
    items: [
      ['GitHub', 'https://github.com/'],
      ['MDN Web Docs', 'https://developer.mozilla.org/en-US/'],
      ['TypeScript Handbook', 'https://www.typescriptlang.org/docs/handbook/intro.html'],
      ['Vite', 'https://vite.dev/'],
      ['Chrome Extensions', 'https://developer.chrome.com/docs/extensions'],
    ],
  },
  {
    title: 'Design',
    color: '#ec4899',
    icon: 'star',
    items: [
      ['Figma', 'https://www.figma.com/'],
      ['Google Fonts', 'https://fonts.google.com/'],
      ['Material Design', 'https://m3.material.io/'],
      ['Web Design on MDN', 'https://developer.mozilla.org/en-US/docs/Learn_web_development'],
    ],
  },
  {
    title: 'Reading',
    color: '#f97316',
    icon: 'document',
    items: [
      ['Hacker News', 'https://news.ycombinator.com/'],
      ['web.dev', 'https://web.dev/'],
      ['My GitHub', 'https://github.com/'],
      ['Vite Guide', 'https://vite.dev/'],
      ['MDN Docs', 'https://developer.mozilla.org/en-US/'],
      ['Design Systems on Wikipedia', 'https://en.wikipedia.org/wiki/Design_system'],
    ],
  },
  {
    title: 'Travel',
    color: '#22c55e',
    icon: 'heart',
    items: [
      ['OpenStreetMap', 'https://www.openstreetmap.org/'],
      ['Wikivoyage', 'https://en.wikivoyage.org/wiki/Main_Page'],
    ],
  },
];
const LOOSE: Bookmark[] = [
  ['Wikipedia', 'https://en.wikipedia.org/wiki/Main_Page'],
  ['YouTube', 'https://www.youtube.com/'],
];

class Browser {
  private socket: WebSocket;
  private nextId = 0;
  private pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void }>();
  private loads = new Map<string, () => void>();

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as CdpMessage;
      if (message.method === 'Page.loadEventFired' && message.sessionId) this.loads.get(message.sessionId)?.();
      if (message.id === undefined) return;
      const call = this.pending.get(message.id);
      this.pending.delete(message.id);
      if (message.error) call?.reject(new Error(message.error.message));
      else call?.resolve(message.result ?? {});
    });
  }

  static async connect(url: string): Promise<Browser> {
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener('open', () => resolve(), { once: true });
      socket.addEventListener('error', () => reject(new Error('Cannot connect to Chromium')), { once: true });
    });
    return new Browser(socket);
  }

  send(method: string, params: object = {}, sessionId?: string): Promise<Record<string, unknown>> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  async open(url: string, width: number, height: number, scale: number, timeoutMs = 20_000): Promise<Page> {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, targetId as string, sessionId as string);
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    const loaded = new Promise<void>((resolve) => this.loads.set(sessionId as string, resolve));
    await page.send('Page.navigate', { url });
    await Promise.race([loaded, sleep(timeoutMs)]);
    this.loads.delete(sessionId as string);
    return page;
  }
}

class Page {
  private browser: Browser;
  private targetId: string;
  private sessionId: string;

  constructor(browser: Browser, targetId: string, sessionId: string) {
    this.browser = browser;
    this.targetId = targetId;
    this.sessionId = sessionId;
  }

  send(method: string, params: object = {}): Promise<Record<string, unknown>> {
    return this.browser.send(method, params, this.sessionId);
  }

  async evaluate(expression: string): Promise<unknown> {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    }) as unknown as EvaluateResult;
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  /** Waits until the expression is truthy; a view that never appears is an error, not a bad picture. */
  async waitFor(expression: string): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await this.evaluate(`Boolean(${expression})`)) return;
      await sleep(50);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  }

  async click(expression: string, button: 'left' | 'right' = 'left'): Promise<void> {
    await this.waitFor(expression);
    const [x, y] = await this.evaluate(`(() => {
      const box = (${expression}).getBoundingClientRect();
      return [box.x + Math.min(box.width / 2, 60), box.y + box.height / 2];
    })()`) as [number, number];
    for (const type of ['mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
    }
  }

  async capture(): Promise<Buffer> {
    await sleep(400);
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(data as string, 'base64');
  }

  close(): Promise<unknown> {
    return this.browser.send('Target.closeTarget', { targetId: this.targetId });
  }
}

const byText = (selector: string, text: string) =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const button = (title: string) => `document.querySelector('button[title="${title}"]')`;

async function openPanel(browser: Browser, extensionId: string, theme: string): Promise<Page> {
  const page = await browser.open(`chrome-extension://${extensionId}/src/sidepanel.html`, PANEL.width, PANEL.height, 2);
  await page.evaluate(`chrome.storage.local.set({ theme: '${theme}', syncTheme: false })`);
  await page.waitFor(`document.documentElement.classList.contains('theme-${theme}')`);
  await page.waitFor(byText('.node-title', 'Dev'));
  return page;
}

async function addSampleBookmarks(page: Page): Promise<void> {
  await page.evaluate(`(async () => {
    const folders = ${JSON.stringify(FOLDERS)};
    const styles = [];
    for (const { title, color, icon, items } of folders) {
      const folder = await chrome.bookmarks.create({ parentId: '1', title });
      styles.push({ dateAdded: folder.dateAdded, title, path: [title], color, icon });
      for (const [name, url] of items) await chrome.bookmarks.create({ parentId: folder.id, title: name, url });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    for (const [title, url] of ${JSON.stringify(LOOSE)}) await chrome.bookmarks.create({ parentId: '1', title, url });
    await chrome.storage.sync.set({ folderStyles: styles });
  })()`);
}

function frame(shot: Shot): string {
  const single = shot.panels.length === 1;
  const images = shot.panels.map((data) => `<img src="data:image/png;base64,${data}">`).join('');
  return `<!doctype html><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: 1280px; height: 800px; overflow: hidden; background: ${shot.background}; color: ${shot.ink};
      font-family: "Ubuntu Sans", "Segoe UI", Arial, sans-serif; display: flex;
      ${single ? 'align-items: center; justify-content: space-between; padding: 0 84px;' : 'flex-direction: column; align-items: center; justify-content: space-between; padding: 56px 60px 52px;'} }
    .copy { ${single ? 'width: 560px;' : 'text-align: center;'} }
    h1 { font-size: ${single ? 60 : 50}px; line-height: 1.1; font-weight: 700; letter-spacing: -0.02em; text-wrap: balance; }
    p { font-size: ${single ? 27 : 25}px; line-height: 1.4; margin-top: ${single ? 24 : 12}px; opacity: 0.8; text-wrap: balance; }
    .panels { display: flex; gap: 28px; }
    img { display: block; width: ${single ? 460 : 354}px; border-radius: 14px; box-shadow: 0 24px 60px rgba(20, 16, 12, 0.32), 0 0 0 1px rgba(20, 16, 12, 0.12); }
  </style><div class="copy"><h1>${shot.title}</h1><p>${shot.text}</p></div><div class="panels">${images}</div>`;
}

async function capturePanels(browser: Browser, extensionId: string): Promise<Shot[]> {
  const encode = async (page: Page) => (await page.capture()).toString('base64');
  const cream = { background: '#f3ebe0', ink: '#332821' };
  const brown = { background: '#2f2924', ink: '#f6efe8' };

  const main = await openPanel(browser, extensionId, 'light');
  await main.click(byText('.node-title', 'Dev'));
  await main.waitFor(byText('.node-title', 'GitHub'));
  await main.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  const tree = await main.capture();
  fs.writeFileSync(path.join(rootDir, 'docs/images/side-panel.png'), tree);

  await main.click(byText('.node-title', 'Design'), 'right');
  await main.waitFor(byText('.menu-item', 'Open All'));
  await main.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    ...(await main.evaluate(`(() => { const b = ${byText('.menu-item', 'Open All')}.getBoundingClientRect(); return { x: b.x + 40, y: b.y + 8 }; })()`) as object),
  });
  const menu = await encode(main);
  await main.close();

  const search = await openPanel(browser, extensionId, 'dark');
  await search.click(button('Toggle Search'));
  await search.waitFor('document.activeElement?.id === "search-input"');
  await search.send('Input.insertText', { text: 'design' });
  await search.waitFor('document.querySelector(".search-results-header")');
  const results = await encode(search);
  await search.evaluate('chrome.storage.local.set({ isSearchOpen: false })');
  await search.close();

  const themes: string[] = [];
  for (const theme of ['light', 'one-dark-pro', 'everforest']) {
    const page = await openPanel(browser, extensionId, theme);
    themes.push(await encode(page));
    await page.close();
  }

  const actions = await openPanel(browser, extensionId, 'light');
  await actions.click(button('Actions'));
  await actions.click(byText('.modal-btn', 'Duplicate URLs'));
  await actions.click('document.querySelectorAll(".duplicate-btn-delete")[1]');
  await actions.click('document.querySelector(".modal-btn.danger-btn")');
  await actions.waitFor('document.querySelector(".undo-bar") && document.querySelectorAll(".duplicate-group").length === 2');
  const undo = await encode(actions);
  await actions.close();

  return [
    { name: 'screenshot-01-main-side-panel', title: 'Your bookmarks, beside every page', text: 'The full bookmark tree stays open in Chrome’s side panel while you browse.', ...cream, panels: [tree.toString('base64')] },
    { name: 'screenshot-02-search', title: 'Find it in a few keystrokes', text: 'Search titles, URLs, and folders. Each result shows where it lives.', ...brown, panels: [results] },
    { name: 'screenshot-03-open-all', title: 'Open a whole folder at once', text: 'Right-click a folder to open, sort, rename, or style it.', ...cream, panels: [menu] },
    { name: 'screenshot-04-duplicates-undo', title: 'Clear out duplicates, with undo', text: 'Duplicate checks run locally. Changed your mind? Undo within 30 seconds.', ...cream, panels: [undo] },
    { name: 'screenshot-05-themes', title: 'Make it yours', text: 'Seven themes, plus your own folder colors and icons.', ...cream, panels: themes },
  ];
}

async function main(): Promise<void> {
  if (!chromePath) throw new Error('Set CHROME_PATH to a Chromium or Chrome for Testing binary.');
  if (!fs.existsSync(path.join(buildDir, 'manifest.json'))) throw new Error('build/ is missing. Run npm run build first.');

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'widemark-shots-'));
  const chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--load-extension=${buildDir}`,
    '--lang=en-US', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, LANGUAGE: 'en_US' } });
  const exited = new Promise<void>((resolve) => chrome.once('exit', () => resolve()));
  try {
    const endpoint = await new Promise<string>((resolve, reject) => {
      let log = '';
      chrome.stderr.on('data', (chunk: Buffer) => {
        log += chunk.toString();
        const match = /DevTools listening on (ws:\S+)/.exec(log);
        if (match) resolve(match[1]!);
      });
      chrome.once('error', reject);
      chrome.once('exit', () => reject(new Error(`Chromium exited early:\n${log}`)));
    });
    const browser = await Browser.connect(endpoint);

    let extensionId: string | undefined;
    for (let attempt = 0; attempt < 100 && !extensionId; attempt += 1) {
      const { targetInfos } = await browser.send('Target.getTargets') as unknown as { targetInfos: { url: string }[] };
      extensionId = targetInfos.map(({ url }) => /^chrome-extension:\/\/([a-p]{32})\/service-worker-loader\.js/.exec(url)?.[1]).find(Boolean);
      if (!extensionId) await sleep(100);
    }
    if (!extensionId) throw new Error('The extension did not load.');

    const urls = [...new Set([...FOLDERS.flatMap(({ items }) => items), ...LOOSE].map(([, url]) => url))];
    await Promise.all(urls.map(async (url) => {
      const page = await browser.open(url, 1280, 800, 1);
      await sleep(3000);
      await page.close();
    }));

    const setup = await browser.open(`chrome-extension://${extensionId}/src/sidepanel.html`, PANEL.width, PANEL.height, 1);
    await addSampleBookmarks(setup);
    await setup.close();

    for (const shot of await capturePanels(browser, extensionId)) {
      const page = await browser.open('about:blank', 1280, 800, 1);
      const { frameTree } = await page.send('Page.getFrameTree') as unknown as { frameTree: { frame: { id: string } } };
      await page.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: frame(shot) });
      await page.waitFor('[...document.images].every((image) => image.complete && image.naturalWidth > 0)');
      const file = path.join(outDir, `${shot.name}.png`);
      fs.writeFileSync(file, await page.capture());
      await page.close();
      console.log(`Created ${path.relative(rootDir, file)}`);
    }
  } finally {
    chrome.kill();
    await exited;
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

await main();
