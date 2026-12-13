// Isolated tests for the real-time status protocol and SVG preview.
// Run from the application folder with Node + playwright-core and Microsoft Edge.
// External requests are blocked. No installed client is launched.
const {chromium} = require('playwright-core');
const fs = require('node:fs'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge', headless: true, args: ['--disable-background-networking']
  });
  const root = process.env.PROOF_DIR;
  if (root) fs.mkdirSync(root, { recursive:true });
  const errors = [];
  async function shot(page, name) {
    if (root) await page.screenshot({path:path.join(root,name+'.png')});
  }
  async function open(app, mode = 'real', reduced = false, timed = false) {
    const page = await browser.newPage({
      viewport: {width:1120,height:630}, reducedMotion: reduced ? 'reduce' : 'no-preference'
    });
    page.on('pageerror', e => errors.push(e.message));
    if (timed) {
      await page.clock.install({time:new Date('2026-12-13T04:00:00Z')});
      await page.clock.pauseAt(new Date('2026-12-13T04:00:02Z'));
    }
    page.on('console', m => { if (m.type()==='error') errors.push(m.text().slice(0,140)); });
    const local = mode === 'file';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (local && url.protocol === 'file:') return route.continue();
      const name = url.pathname.slice(1);
      if (url.host !== 'sandrone.local' ||
          !/^(index\.html|theme\.css|main\.js|(icons|art)\/[\w-]+\.svg)$/.test(name)) return route.abort();
      return route.fulfill({path:path.resolve(name)});
    });
    await page.addInitScript(() => {
      window.sent = [];
      const bus = new EventTarget();
      window.chrome.webview = {
        postMessage: value => window.sent.push(value),
        addEventListener: bus.addEventListener.bind(bus)
      };
      window.receive = data => bus.dispatchEvent(new MessageEvent('message', {data}));
    });
    const url = local ? pathToFileURL(path.resolve('index.html')).href : 'https://sandrone.local/index.html';
    await page.goto(url + '?app=' + app + '&preview=' + (mode === 'preview' ? 1 : 0) + '&bridge=2');
    await page.locator('#poster').evaluate(img => img.decode());
    return page;
  }
  const messages = page => page.evaluate(() => window.sent);
  const step = (page,app,stage,message) => page.evaluate(
    state => window.receive(state), {type:'state',app,stage,message}
  );
  const count = page => page.locator('.track .reached').count();
  const label = page => page.locator('#label').textContent();
  const pose = page => page.locator('#poster').getAttribute('src');

  try {
    const dsh = await open('dsh');
    assert.equal(await pose(dsh),'art/dsh-intro.svg');
    assert.equal(await count(dsh),1);
    assert.equal(await label(dsh),'正在启动 DSH');
    await shot(dsh,'first');
    await step(dsh,'codex','ready'); // wrong app
    await step(dsh,'dsh','unknown');
    assert.equal(await count(dsh),1);
    await step(dsh,'dsh','process');
    assert.equal(await count(dsh),2);
    await dsh.setViewportSize({ width:576,height:324 });
    await step(dsh,'dsh','slow','仍在等待 DeepSeek Harness 的窗口，关闭动画不会中断启动。');
    const slow = await dsh.locator('.clockline').boundingBox();
    assert(slow.y + slow.height < 312);
    await shot(dsh,'slow');
    await dsh.setViewportSize({ width:1120,height:630 });
    assert.equal(await count(dsh),2);
    await dsh.locator('#minimize').click();
    assert.deepEqual(await messages(dsh),['minimize']);
    await step(dsh,'dsh','window');
    assert.equal(await count(dsh),3);
    await shot(dsh,'waiting');

    const codex = await open('codex','real',true);
    assert.equal(await pose(codex),'art/codex.svg');
    assert(await codex.locator('#remark').isHidden());
    await step(codex,'codex','error','未能打开应用，请检查安装位置。<i>示例</i>');
    assert.equal(await codex.locator('#reason i').count(),0);
    assert(await codex.locator('#retry').isVisible());
    assert(await codex.locator('.clockline').isHidden());
    await shot(codex,'failed');
    await codex.locator('#retry').click();
    await codex.locator('#retry').evaluate(button => button.click());
    assert.deepEqual(await messages(codex),['retry']);
    assert.equal(await count(codex),1);
    await step(codex,'codex','window'); // a quick app may skip a milestone
    assert.equal(await count(codex),3);
    await shot(codex,'codex');
    await codex.keyboard.press('Escape');
    await codex.keyboard.press('Escape');
    assert.deepEqual(await messages(codex),['retry','close']);
    await codex.close();

    const tea = await open('dsh','real',true,true);
    const words = tea.locator('#dialogue'), panel = tea.locator('#remark');
    const scenes = await tea.evaluate(() => teaTalk);
    const pairs = new Map(scenes.map(scene => scene.map(lines => lines.join(''))));
    const seen = new Set();
    await step(tea,'dsh','process');
    await tea.clock.fastForward(160);
    for (let i=0; i < 2*scenes.length; ++i) {
      assert(await panel.isVisible());
      const line = await words.textContent();
      if (i%2) assert.equal(line,pairs.get([...seen].at(-1)));
      else assert(pairs.has(line));
      assert(!seen.has(line));
      seen.add(line);
      for (const width of [576,1120]) {
        await tea.setViewportSize({width,height:width*9/16});
        assert(await panel.evaluate(el => {
          const frame = el.getBoundingClientRect();
          const inner = el.querySelector('#dialogue').getBoundingClientRect();
          return inner.width < frame.width*.94 && inner.bottom <= frame.bottom &&
            frame.right < document.documentElement.clientWidth*.57 &&
            frame.left > document.documentElement.clientWidth*.35;
        }),line);
      }
      await tea.clock.fastForward(4000);
    }
    assert.equal(seen.size,32);
    assert.notEqual(await words.textContent(),[...seen][30]);
    assert.equal(await count(tea),2);
    assert.deepEqual(await messages(tea),[]);
    await step(tea,'dsh','error','应用已退出');
    await tea.clock.fastForward(9000);
    assert(await panel.isHidden());
    await tea.locator('#retry').evaluate(el=>el.click());
    await tea.clock.fastForward(200);
    assert(await panel.isVisible());
    await step(tea,'dsh','ready');
    await tea.clock.fastForward(6000);
    assert(await panel.isHidden());
    assert.deepEqual(await messages(tea),['retry']);
    await tea.close();

    const conversation = await open('dsh');
    await step(conversation,'dsh','process');
    const bubble = conversation.locator('#remark');
    await bubble.waitFor({state:'visible'});
    await conversation.waitForTimeout(460);
    const firstLine=await bubble.textContent();
    await shot(conversation,'tea-first');
    await conversation.waitForFunction(a=>document.querySelector('#remark').textContent!==a,firstLine,{timeout:7500});
    await conversation.waitForTimeout(460);
    await shot(conversation,'tea-next');
    assert.equal(await count(conversation),2);
    assert.deepEqual(await messages(conversation),[]);
    await step(conversation,'dsh','ready');
    assert(await bubble.isHidden());
    await conversation.close();

    for (const mode of ['file','preview']) {
      const demo = await open('codex',mode);
      assert(await demo.locator('#demo').isVisible());
      assert(await demo.locator('.clockline').isHidden());
      assert.match(await pose(demo),/codex-intro\.svg\?take=\d+#preview/);
      await step(demo,'codex','error','test');
      assert(await demo.locator('#alert').isHidden());
      await demo.locator('#other').click();
      const prev = await pose(demo);
      assert.match(prev,/dsh-intro\.svg\?take=\d+#preview/);
      await demo.locator('#replay').click();
      assert.notEqual(await pose(demo),prev);
      await demo.waitForTimeout(360);
      assert(await demo.locator('#remark').isHidden());
      await shot(demo,'sequence-'+mode);
      if (mode==='file') {
        await demo.locator('#remark').waitFor({state:'visible',timeout:6500});
        await demo.locator('#other').click();
        await demo.waitForTimeout(500);
        assert(await demo.locator('#remark').isHidden());
      }
      assert.deepEqual(await messages(demo),[]);
      await demo.close();
    }

    // Advance JS well past any previous end time. The host is authoritative.
    await dsh.clock.install();
    await dsh.clock.fastForward(60000);
    assert.deepEqual(await messages(dsh),['minimize']);
    assert.equal(await count(dsh),3);
    await step(dsh,'dsh','ready');
    assert.equal(await count(dsh),4);
    assert.equal(await label(dsh),'已就绪');
    assert.deepEqual(await messages(dsh),['minimize']);
    await dsh.keyboard.press('Space');
    await dsh.keyboard.press('Space');
    assert.deepEqual(await messages(dsh),['minimize','close']);
    assert.deepEqual(errors,[]);
    console.log('PASS: 16 scenes / 32 lines, rotation, no repeats, bounds, app isolation, launch stages, fast/slow/reduced motion, close, minimize, retry, safe preview, replay and switch.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
