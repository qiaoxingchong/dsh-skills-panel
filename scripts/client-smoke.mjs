/**
 * Offline smoke for the Client half: loads client.js into a fake module loader, renders the
 * tab with a stubbed React and a seeded state, and walks the tree. Three renders: the plain
 * list, the token field with a token file in place, and the token field on an old host.
 */
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const state = JSON.parse(readFileSync(new URL('./state.sample.json', import.meta.url), 'utf8'))

const noop = () => {}
const element = (type, props, children) => ({ type, props: { ...(props ?? {}), children } })

/** One React stub for the whole run: each render replays its own useState seed. */
const seedBox = { queue: [] }
const React = {
  createElement: (type, props, ...children) => element(type, props, children.length <= 1 ? children[0] : children),
  useState: (init) => {
    const given = seedBox.queue.length > 0 ? seedBox.queue.shift() : undefined
    return [given === undefined ? init : given, noop]
  },
  useEffect: noop,
  useLayoutEffect: noop,
  useRef: (value) => ({ current: value }),
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  Fragment: 'Fragment',
}

const captured = { module: undefined }
new Function('window', 'navigator', 'console', source)(
  { __ModuleLoader__: { load: (module) => (captured.module = module) } },
  { language: 'zh-CN' },
  console,
)

if (captured.module === undefined) throw new Error('the client module did not register itself')
const face = captured.module.factory((name) => (name === 'react' ? React : undefined))
if (!Array.isArray(face.inject) || !face.inject.includes('betterSidebar')) throw new Error('inject must ask for betterSidebar')
if (face.inject.includes('slots')) throw new Error('the settings page and the panel page are gone: no slots needed')

const registered = { tab: undefined }
face.apply({
  get: (name) => (name === 'betterSidebar' ? { registerTab: (tab) => ((registered.tab = tab), noop) } : undefined),
  effect: (callback) => callback(),
})

if (registered.tab === undefined) throw new Error('no tab was registered')
const tab = registered.tab

// Panel's useState order: data, phase, error, checking, updating, confirming, note, expanded,
// tokenOpen, tokenInfo, tokenDraft, tokenBusy, tokenMsg, tokenMsgWarn.
const BASE = [state, 'ready', '', false, false, false, '', ['repo:mattpocock/skills', 'repo:blader/humanizer']]
const TAIL = [false, null, '', false, '', false]

function render(overrides) {
  const seed = [...BASE, ...TAIL]
  for (const [index, value] of Object.entries(overrides ?? {})) seed[Number(index)] = value
  seedBox.queue = seed

  const text = []
  const classes = new Set()
  const hrefs = new Set()
  const attrs = new Map()
  const disabled = new Set()
  const walk = (node) => {
    if (node === null || node === undefined || node === false || node === true) return
    if (typeof node === 'string' || typeof node === 'number') {
      text.push(String(node))
      return
    }
    if (Array.isArray(node)) {
      for (const one of node) walk(one)
      return
    }
    if (typeof node === 'object' && node.props !== undefined) {
      if (typeof node.type === 'function') {
        walk(node.type(node.props))
        return
      }
      if (typeof node.props.className === 'string') {
        for (const one of node.props.className.split(/\s+/)) if (one !== '') classes.add(one)
      }
      for (const [name, value] of Object.entries(node.props)) {
        if (name === 'children') continue
        if (typeof value === 'string' && (name === 'title' || name === 'aria-label')) text.push(value)
        if (name === 'aria-expanded') attrs.set('aria-expanded', value)
      }
      if (typeof node.props.href === 'string') hrefs.add(node.props.href)
      if (node.props.disabled === true && typeof node.props.children !== 'object') disabled.add(String(node.props.children))
      walk(node.props.children)
      return
    }
  }
  walk(tab.component({ scope: { sessionId: 's1', cwd: 'E:\\SkillManagement' }, visible: true }))
  return { text: text.join(' | '), classes, hrefs, attrs, disabled }
}

const list = render()
const checks = [
  ['tab id', tab.id === 'dsh-skills-panel'],
  ['tab title', tab.title() === '技能库'],
  ['single', tab.single === true],
  ['meta total', list.text.includes('61 个')],
  ['meta updates', list.text.includes('0 个有新版')],
  ['group repo', list.text.includes('mattpocock/skills')],
  ['group count', list.text.includes('· 38')],
  ['github link', list.hrefs.has('https://github.com/mattpocock/skills')],
  ['expanded row', list.text.includes('ask-matt')],
  ['status text', list.text.includes('最新')],
  ['zh tooltip name', list.text.includes('技能路由')],
  ['zh tooltip text', list.text.includes('不知道用哪个技能时问它')],
  ['zh title cell', list.classes.has('dsp-zh-name') && list.text.includes('技能路由')],
  ['zh description row', list.classes.has('dsp-desc')],
  ['check button', list.text.includes('检查更新')],
  ['footer row', list.classes.has('dsp-foot')],
  ['open labels door', list.text.includes('打开标签文件')],
  ['token door closed', list.text.includes('GitHub 令牌') && list.attrs.get('aria-expanded') === 'false'],
  ['no token field by default', !list.classes.has('dsp-token')],
]

const tokenFile = {
  tokenSource: 'file',
  envToken: '',
  hasTokenFile: true,
  version: '0.2.6',
  features: ['token', 'token-file-first'],
  rate: { limit: 5000, remaining: 4999, status: 200 },
}
const openFile = render({ 8: true, 9: tokenFile })
checks.push(
  ['token field open', openFile.classes.has('dsp-token')],
  ['token door expanded', openFile.attrs.get('aria-expanded') === 'true'],
  ['token source shown', openFile.text.includes('当前：本机 token 文件，每小时 5000 次')],
  ['token quota shown', openFile.text.includes('剩余 4999/5000')],
  ['save/clear/close', openFile.text.includes('保存') && openFile.text.includes('清除') && openFile.text.includes('收起')],
  ['short hint', openFile.text.includes('存到 ~/.dsh/skills-panel/token')],
  ['classic token link', openFile.hrefs.has('https://github.com/settings/tokens/new?scopes=public_repo&description=dsh-skills-panel')],
  ['fine-grained link', openFile.hrefs.has('https://github.com/settings/personal-access-tokens/new')],
  ['clear enabled with a token file', !openFile.disabled.has('清除')],
)

const openNone = render({ 8: true, 9: { tokenSource: 'none', envToken: '', hasTokenFile: false, version: '0.2.6', features: ['token'], rate: { limit: 60, remaining: 60, status: 200 } } })
checks.push(
  ['anonymous state', openNone.text.includes('当前：免登录，每小时 60 次')],
  ['clear disabled without a file', openNone.disabled.has('清除')],
)

const openStale = render({ 8: true, 9: { tokenSource: 'none', envToken: '', hasTokenFile: false, version: '0.2.3', rate: { limit: 0, remaining: 0, status: 0 } } })
// The "this field needs the new host" sentence is produced by loadToken after the real /info
// answer; offline there is no fetch, so only the consequence is asserted here.
checks.push(['save disabled on an old host', openStale.disabled.has('保存')])

let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failed += 1
}
if (failed > 0) {
  // The style block is the first child, so skip past it when showing what was rendered.
  const tailOf = (one) => one.slice(one.indexOf('</style>') + 8).slice(0, 900)
  console.log('rendered text:', tailOf(list.text))
  console.log('open text:', tailOf(openFile.text))
  process.exitCode = 1
}
