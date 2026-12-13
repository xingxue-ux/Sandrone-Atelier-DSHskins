'use strict'
const $ = id => document.getElementById(id)
const bridge = window.chrome?.webview
const apps = ['dsh', 'codex']
let loaded = false, busy = true, installed = false
const demo = new URLSearchParams(location.search).get('demo')
function sample() {
  const h = new Date().getHours()
  const name = $('name').value.trim()
  const hello = $('greeting').value.trim() || (h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好')
  const line = hello + (name && !/[，,。！？!?：:、…]$/u.test(hello) ? '，' : '') + name
  $('sample').textContent = line
  $('sample').classList.toggle('long', line.length > 13)
}
function refresh() {
  document.querySelectorAll('input,button').forEach(x => x.disabled = busy)
  $('name').disabled = $('greeting').disabled = busy || !$('dsh').checked
  $('apply').disabled = busy || !apps.some(id => $(id).checked)
  $('undo').disabled = $('apply').disabled || !installed
  $('apply').textContent = installed ? '保存并应用' : '一键应用'
  sample()
}
function status(message, error=false) {
  $('status').textContent = message
  $('status').classList.toggle('error', error)
}
function receive(data) {
  busy = false
  if (data.type === 'state') {
    if (!loaded) {
      $('name').value = data.name
      $('greeting').value = data.greeting
    }
    for (const id of apps) {
      $(id + 'Info').textContent = data[id] ? (id === 'dsh' ? '已找到 · 开场与界面' : '已找到 · 开场、配色与字体') : '未找到 · 请手动选择'
      if (!loaded) $(id).checked = data[id] && (!data.installed || (data.selected?.[id] ?? true))
      if (data.picked === id || data.picked === 'all') $(id).checked = data[id]
    }
    installed = data.installed
    loaded = true
  }
  status(data.message || '首次应用或还原前，请先从系统托盘退出 DSH。', data.error)
  refresh()
}
function send(action, app='') {
  if (!bridge) {
    if (action === 'preview') location.href = 'index.html?preview=1&app=' + app
    else if (demo) receive({ type: 'state', dsh:true, codex:true, installed:action !== 'undo', message:'演示模式，不会修改本机设置。' })
    return
  }
  if (busy && action !== 'init') return
  busy = true
  refresh()
  status(action === 'apply' ? '正在应用，请稍候…' : action === 'undo' ? '正在还原…' : '正在准备…')
  bridge.postMessage({ action, app, dsh:$('dsh').checked, codex:$('codex').checked, name:$('name').value, greeting:$('greeting').value })
}
for (const id of apps) $(id).onchange = refresh
for (const id of ['name','greeting']) $(id).oninput = sample
for (const id of ['detect','apply','undo']) $(id).onclick = () => send(id)
for (const button of document.querySelectorAll('[data-pick]')) button.onclick = () => send('pick', button.dataset.pick)
for (const button of document.querySelectorAll('[data-preview]')) button.onclick = () => send('preview', button.dataset.preview)
if (bridge) {
  bridge.addEventListener('message', e => receive(e.data))
  send('init')
} else if (demo) receive({type:'state',dsh:true,codex:true,installed:demo==='2',name:'旅行者',greeting:''})
else status('请双击 Sandrone.exe 打开主题设置。')


