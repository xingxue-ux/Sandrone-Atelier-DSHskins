'use strict';
// Only the native host starts and observes the client. The animation has no launch
// timer or completion callback, and a regular browser gets a preview only.
const one = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const shell = location.origin === 'https://sandrone.local' ? window.chrome?.webview : null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const preview = !shell || params.get('preview') !== '0';
const original = params.get('app') === 'dsh' ? 'dsh' : 'codex';
const names = { codex: 'Codex', dsh: 'DSH' };
const stage = one('#stage'), poster = one('#poster'), label = one('#label');
const line = one('.clockline'), failure = one('#alert'), dots = [...one('.track').children];
const steps = ['starting', 'process', 'window', 'ready'];
const phrases = {
  starting: '正在启动 ' + names[original],
  process: '应用进程已启动',
  window: '正在等待窗口响应',
  ready: '已就绪',
  slow: '仍在等待应用就绪'
};
let current = original, take = 0, dismissed = false;

// Original two-beat vignettes. Only the speech changes on a timer.
// Keep every line short enough for the narrow space between the title and the face.
const teaTalk = [
  [['请坐。靠窗的位置，','我给你留着呢。'], ['这把椅子认得你。','瞧，它自己挪过来了。']],
  [['那孩子学会偷懒了。','我让它替我搅茶……'], ['它倒好，又造了个','更小的人偶来搅。']],
  [['那块小蛋糕，','你已经看了三次了。'], ['拿去吧。上面的草莓','可得留给我。']],
  [['这台新茶壶？','我只改了十七处。'], ['当然算微调。','壶柄就没动过呀。']],
  [['糖放一块，对吧？','我记性一向很好。'], ['……那张小纸条？','那是给人偶看的。']],
  [['别急着端杯子。','它会自己走过来。'], ['……它绕了点远路。','在躲那碟饼干呢。']],
  [['你又在敲桌子了。','再敲两下试试？'], ['听见了吗？','它在给你伴奏。']],
  [['今天的饼干，','齿数总算对了。'], ['要尝一块吗？','先让我把这圈转完。']],
  [['想夸我的话，','不妨说得具体些。'], ['……说茶好喝也行。','是我亲手泡的。']],
  [['这只怀表慢了半拍。','你也听出来了？'], ['倒是难得。','把那把小镊子给我。']],
  [['小心袖口。','差点就沾上奶油了。'], ['手伸过来。','袖扣又松了，我瞧瞧。']],
  [['你先看见了发条？','眼光倒是不错。'], ['其他人只顾着数','杯沿上有几朵花。']],
  [['请把茶匙递给我。','对，最小的那把。'], ['你怎么知道','它也是上弦的钥匙？']],
  [['尝尝今天的红茶。','我把水温降了两度。'], ['你上次皱了下眉。','我当然看得见。']],
  [['来猜猜看。','哪只人偶是新做的？'], ['盯着点心看的那只。','还没教它礼仪呢。']],
  [['每位客人的口味，','人偶都记得。'], ['至于你的……','我用不着问它。']]
];
const remark = one('#remark'), dialogue = one('#dialogue');
let speechTimer, scene = -1, beat = 0;
const deck = [];
function nextScene() {
  if (!deck.length) {
    for (let i = 0; i < teaTalk.length; ++i) deck.push(i);
    for (let i = deck.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck.at(-1) === scene) deck.unshift(deck.pop());
  }
  return deck.pop();
}
function quiet() {
  clearTimeout(speechTimer);
  remark.hidden = true;
  remark.classList.remove('leaving');
}
function speak() {
  if (current !== 'dsh' || dismissed || stage.dataset.step === 'ready' ||
      stage.dataset.step === 'error' || poster.hidden) return;
  if (!beat) scene = nextScene();
  const lines = teaTalk[scene][beat];
  beat = 1 - beat;
  dialogue.replaceChildren(document.createTextNode(lines[0]), document.createElement('br'),
                           document.createTextNode(lines[1]));
  remark.hidden = false;
  remark.classList.remove('leaving');
  // A cold start can be just a few seconds. Leave room for the reply.
  // Preview and reduced-motion modes keep a leisurely reading pace.
  const leisurely = preview || reduced.matches;
  const hold = (leisurely ? 2520 : beat ? 1330 : 1910) + lines.join('').length * 46;
  speechTimer = setTimeout(() => {
    if (reduced.matches) { speak(); return; }
    remark.classList.add('leaving');
    speechTimer = setTimeout(speak, 165);
  }, hold);
}
function beginTalk() {
  quiet();
  if (current !== 'dsh') return;
  beat = 0;
  // The preview opens on the watch before the character arrives.
  speechTimer = setTimeout(speak, preview && !reduced.matches ? 3080 : 60);
}
window.addEventListener('pagehide', quiet);
window.addEventListener('pageshow', e => { if (e.persisted) beginTalk(); });

function render(state) {
  if (dismissed || preview || state?.type !== 'state' || state.app !== original) return;
  const { stage: value, message } = state;
  const index = steps.indexOf(value);
  if (index === -1 && value !== 'slow' && value !== 'error') return;
  const detail = typeof message === 'string' ? message.trim() : '';
  stage.dataset.step = value;
  const error = value === 'error';
  if (error || value === 'ready') quiet();
  failure.hidden = !error;
  line.hidden = error;
  if (error) {
    one('#reason').textContent = detail || '无法打开 ' + names[original] + '。';
    return;
  }
  label.textContent = detail || phrases[value];
  if (index === -1) return; // Slow waits keep their last observed milestone.
  dots.forEach((dot, i) => {
    dot.classList.toggle('reached', i <= index);
    dot.classList.toggle('active', i === index && value !== 'ready');
  });
}

function play(app) {
  current = app;
  stage.dataset.app = app;
  const name = names[app];
  document.title = name + ' · 午后茶歇' + (preview ? ' · 预览' : '');
  one('#other').textContent = '切换至 ' + (app === 'dsh' ? 'Codex' : 'DSH');
  one('#fallback').textContent = name;
  one('#fallback').hidden = true;
  poster.hidden = false;
  // The preview fragment requests the long illustrated opening. The same
  // base artwork paints immediately in live mode, even during a quick start.
  poster.src = reduced.matches ? 'art/' + app + '.svg' :
    'art/' + app + '-intro.svg' + (preview ? '?take=' + (++take) + '#preview' : '');
  one('#replay').hidden = reduced.matches;
  beginTalk();
}

function closeSplash() {
  if (dismissed || !shell) return;
  dismissed = true;
  quiet();
  shell.postMessage('close');
}

poster.addEventListener('error', () => {
  quiet();
  poster.hidden = true;
  one('#fallback').hidden = false;
});
one('#dismiss').onclick = closeSplash;
one('#minimize').onclick = event => {
  if (event.detail > 0) event.currentTarget.blur();
  if (!dismissed) shell?.postMessage('minimize');
};
one('#retry').onclick = () => {
  if (preview || dismissed || stage.dataset.step !== 'error') return;
  render({ type: 'state', app: original, stage: 'starting' });
  beginTalk();
  shell.postMessage('retry');
};
document.addEventListener('keydown', e => {
  if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape') { closeSplash(); return; }
  if (document.activeElement instanceof HTMLButtonElement) return;
  if (['Space', 'Enter', 'NumpadEnter'].includes(e.code)) {
    e.preventDefault();
    if (preview) play(current);
    else if (stage.dataset.step !== 'error') closeSplash();
  }
});

if (preview) {
  one('#other').onclick = () => play(current === 'dsh' ? 'codex' : 'dsh');
  one('#replay').onclick = () => play(current);
  one('#demo').hidden = false;
} else {
  shell.addEventListener('message', e => render(e.data));
  render({ type: 'state', app: original, stage: 'starting' });
}
reduced.addEventListener('change', () => play(current));
one('#bar').hidden = !shell;
play(original);
stage.hidden = false;
