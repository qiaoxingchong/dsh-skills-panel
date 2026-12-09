/**
 * Offline smoke for the Client half: loads client.js into a fake module loader,
 * renders the panel with a stubbed React and a seeded state, and walks the tree.
 */
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

const captured = { module: undefined }
const noop = () => {}
const element = (type, props, children) => ({ type, props: { ...(props ?? {}), children } })

function seededReact(seed) {
  const queue = [...seed]
  const next = () => (queue.length > 0 ? queue.shift() : undefined)
  return {
    createElement: (type, props, ...children) => element(type, props, children.length <= 1 ? children[0] : children),
    useState: (init) => {
      const given = next()
      return [given === undefined ? init : given, noop]
    },
    useEffect: noop,
    useLayoutEffect: noop,
    useRef: (value) => ({ current: value }),
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    Fragment: 'Fragment',
  }
}

const state = JSON.parse(readFileSync(new URL('./state.sample.json', import.meta.url), 'utf8'))
const React = seededReact([state, 'ready', '', false, false, false, '', ['repo:mattpocock/skills', 'repo:blader/humanizer'], false, true])

const requireStub = (name) => {
  if (name === 'react') return React
  throw new Error(`unexpected require ${name}`)
}

new Function('window', 'navigator', 'console', source)(
  { __ModuleLoader__: { load: (module) => (captured.module = module) } },
  { language: 'zh-CN' },
  console,
)

if (captured.module === undefined) throw new Error('the client module did not register itself')
const face = captured.module.factory(requireStub)
if (!Array.isArray(face.inject) || !face.inject.includes('betterSidebar')) throw new Error('inject must ask for betterSidebar')

const registered = { tab: undefined }
face.apply({
  get: (name) => (name === 'betterSidebar' ? { registerTab: (tab) => ((registered.tab = tab), noop) } : name === 'locale' ? undefined : undefined),
  effect: (callback) => callback(),
})

if (registered.tab === undefined) throw new Error('no tab was registered')
const tab = registered.tab
const text = []
const classes = new Set()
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
    }
    if (typeof node.props.href === 'string') text.push(`href:${node.props.href}`)
    walk(node.props.children)
    return
  }
}

const tree = tab.component({ scope: { sessionId: 's1', cwd: 'E:\\SkillManagement' }, visible: true })
walk(tree)

const joined = text.join(' | ')
const checks = [
  ['tab id', tab.id === 'dsh-skills-panel'],
  ['tab title', tab.title() === '技能库'],
  ['single', tab.single === true],
  ['meta total', joined.includes('61 个')],
  ['meta updates', joined.includes('0 个有新版')],
  ['group repo', joined.includes('mattpocock/skills')],
  ['group count', joined.includes('· 38')],
  ['github link', joined.includes('href:https://github.com/mattpocock/skills')],
  ['expanded row', joined.includes('ask-matt')],
  ['status text', joined.includes('最新')],
  ['zh tooltip name', joined.includes('技能路由')],
  ['zh tooltip text', joined.includes('不知道用哪个技能时问它')],
  ['zh title cell', classes.has('dsp-zh-name') && joined.includes('技能路由')],
  ['zh description row', classes.has('dsp-desc')],
  ['check button', joined.includes('检查更新')],
]
let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failed += 1
}
if (failed > 0) {
  console.log('rendered text:', joined.slice(0, 2000))
  process.exitCode = 1
}
