/**
 * Offline smoke for the wide "技能库" page (the left-sidebar global panel, the only entry):
 * loads client.js, renders HubPage with a stubbed React and a seeded state, and walks the tree.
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
const components = new Map()
const slots = {
  register: (spec, component) => {
    components.set(spec.name, component)
    return noop
  },
  inject: (name, factory) => factory(),
}
face.apply({
  slots,
  get: () => undefined,
  effect: (callback) => callback(),
})

// HubPage's useState order: data, phase, error, checking, translating, updating, confirming,
// note, tokenOpen, tokenInfo, tokenDraft, tokenBusy, tokenMsg, tokenMsgWarn, query, root, repo,
// state, room. The last three fall through to their own seeds ('' and 0 = "not measured yet"),
// which is what the offline render wants: the measured page height only exists in a real browser.
const HUB_BASE = [state, 'ready', '', false, false, false, false, '']
const HUB_TAIL = [false, null, '', false, '', false, '', '']

function renderHub(overrides) {
  const seed = [...HUB_BASE, ...HUB_TAIL]
  for (const [index, value] of Object.entries(overrides ?? {})) seed[Number(index)] = value
  seedBox.queue = seed
  const render = components.get('main')
  if (typeof render !== 'function') throw new Error('the main page was not registered')

  const text = []
  const classes = new Set()
  const attrs = new Map()
  const hrefs = new Set()
  const disabled = new Set()
  let columns = 0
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
      if (node.type === 'button' && node.props.disabled === true) disabled.add(String(node.props.children))
      if (node.type === 'th') columns += 1
      if (typeof node.props.className === 'string') {
        for (const one of node.props.className.split(/\s+/)) if (one !== '') classes.add(one)
      }
      for (const [name, value] of Object.entries(node.props)) {
        if (name === 'children') continue
        if (typeof value === 'string' && (name === 'title' || name === 'placeholder' || name === 'aria-label')) text.push(value)
        if (name === 'aria-expanded') attrs.set('aria-expanded', String(value))
        if (name === 'href' && typeof value === 'string') hrefs.add(value)
      }
      walk(node.props.children)
      return
    }
  }
  walk(render())
  return { text: text.join(' | '), classes, attrs, hrefs, disabled, columns }
}

const checks = []

// 夹具必须和宿主的 /state 同形：每条技能都带 root/rootLabel，且每个 root 都在 places 里。
// 这里歪了，下面关于下拉条数与筛选的断言就只是在测一个真机上不存在的形状。
const sampleRows = state.groups.flatMap((group) => group.items)
const samplePlaces = new Set((state.places ?? []).map((place) => place.path))
checks.push([
  '夹具每条技能都带根目录',
  sampleRows.every(
    (row) =>
      typeof row.root === 'string' &&
      row.root !== '' &&
      typeof row.rootLabel === 'string' &&
      row.rootLabel !== '' &&
      samplePlaces.has(row.root),
  ),
])

const closed = renderHub({ 8: false })
checks.push(['页面标题', closed.text.includes('技能库')])
checks.push(['检查更新按钮', closed.text.includes('检查更新')])
checks.push(['令牌按钮', closed.text.includes('GitHub 令牌')])
checks.push(['未展开时没有输入框', !closed.text.includes('ghp_… 或 github_pat_…')])
checks.push(['路径下拉带全部路径', closed.text.includes('全部路径')])
checks.push(['路径下拉带用户级目录条数', closed.text.includes('~/.agents/skills · 59')])
checks.push(['路径下拉带空目录', closed.text.includes('~/.dsh/skills · 0')])
checks.push(['路径下拉带工作区目录', closed.text.includes('E:/SkillManagement/.agents/skills · 2')])
checks.push(['表格五列（没有位置列）', closed.columns === 5])
checks.push(['补中文按钮', closed.text.includes('补中文') && !closed.disabled.has('补中文')])

// 翻译中：按钮换成「翻译中…」且被禁用，检查和更新那两条也一样等着
const whileTranslating = renderHub({ 4: true })
checks.push([
  '翻译中禁用翻译按钮',
  whileTranslating.text.includes('翻译中…') && whileTranslating.disabled.has('翻译中…') && whileTranslating.disabled.has('检查更新'),
])
// 翻译完有回执
const afterTranslate = renderHub({ 7: '补了 3 条中文标签。' })
checks.push(['翻译回执写在状态行', afterTranslate.text.includes('补了 3 条中文标签。')])

// 选一个工作区目录：只剩落在那里面的两条，页脚计数跟着收窄
const byWork = renderHub({ 15: 'E:\\SkillManagement\\.agents\\skills' })
checks.push([
  '按路径下拉只剩该目录',
  byWork.text.includes('测试驱动') && byWork.text.includes('代码评审') && !byWork.text.includes('参谋长'),
])
checks.push(['页脚计数跟筛选走', byWork.text.includes('共 2/61 个')])

// 目录本身是空的 vs 目录里有、只是被别的条件筛掉了：两句话不能混
const byEmpty = renderHub({ 15: 'C:\\Users\\Administrator\\.dsh\\skills' })
checks.push(['空目录说得清楚', byEmpty.text.includes('这个目录里没有技能')])
const bySearch = renderHub({ 14: 'zzz' })
checks.push(['筛空不等于目录空', bySearch.text.includes('没有匹配的技能') && !bySearch.text.includes('这个目录里没有技能')])

// ── MCP 那一面（第二个 tab）───────────────────────────────────────────────
// 夹具必须和宿主的 /mcp 同形：每台都有名字，state 落在 mcp-client 的枚举里。
const mcpState = JSON.parse(readFileSync(new URL('./mcp.sample.json', import.meta.url), 'utf8'))
const MCP_ENUM = new Set(['connecting', 'connected', 'reconnecting', 'waiting-credentials', 'failed', 'disabled', 'unknown'])
checks.push([
  'MCP 夹具形状',
  mcpState.mcp === true &&
    Array.isArray(mcpState.servers) &&
    mcpState.servers.every(
      (server) => typeof server.name === 'string' && server.name !== '' && MCP_ENUM.has(server.state),
    ),
])

// HubPage 的 view 是第 19 个 useState（tab/mcp/phase/error/at/open/probes/busy/filter）
const mcpView = (patch) => ({
  tab: 'mcp',
  mcp: mcpState,
  phase: 'ready',
  error: '',
  at: '19:04',
  open: '',
  probes: {},
  busy: '',
  filter: '',
  ...patch,
})

const mcpPage = renderHub({ 19: mcpView() })
checks.push(['MCP tab 有两个 tab 可切', mcpPage.text.includes('技能') && mcpPage.text.includes('MCP')])
checks.push([
  'MCP 列出每一台',
  ['photocraft', 'forma', 'render', 'filesystem', 'windows', 'scratch'].every((name) => mcpPage.text.includes(name)),
])
checks.push(['夹具带工具表来源', mcpState.servers.some((one) => one.source === 'tools' && (one.tools ?? []).length > 0)])
checks.push([
  'MCP 状态说人话',
  mcpPage.text.includes('等凭据') &&
    mcpPage.text.includes('加载失败：起不来或握手超时') &&
    mcpPage.text.includes('已停用') &&
    mcpPage.text.includes('第 3 次'),
])
checks.push(['MCP 把要管的排前面', mcpPage.text.indexOf('filesystem') < mcpPage.text.indexOf('photocraft')])
checks.push(['MCP 页脚声明只读', mcpPage.text.includes('只读：不改配置、不启停、不调用工具')])
checks.push(['MCP tab 不出现技能那边的动作', !mcpPage.text.includes('检查更新') && !mcpPage.text.includes('补中文')])

// 探针结果：工具清单 + 计数 + 缓存标注
const probed = renderHub({
  19: mcpView({
    open: 'photocraft',
    probes: {
      photocraft: {
        ok: true,
        tools: ['doc_new', 'doc_save', 'command_run'],
        truncated: false,
        durationMs: 120,
        serverInfo: { name: 'PhotoCraft', version: '0.9.14' },
        cached: true,
      },
    },
  }),
})
checks.push([
  '探针结果整块渲染',
  probed.text.includes('PhotoCraft v0.9.14') && probed.text.includes('60 秒内缓存') && probed.text.includes('doc_save'),
])

// 工具表来源的服务器：不点探针，详情里直接就有工具清单（这台机器的真实形状）
const fromTools = renderHub({ 19: mcpView({ open: 'forma' }) })
checks.push([
  '工具表来源直接给清单',
  fromTools.text.includes('eval') &&
    fromTools.text.includes('tx') &&
    fromTools.text.includes('4 个工具') &&
    !fromTools.text.includes('展开工具'),
])

// 两种"空"不能混：宿主没有 MCP 服务 vs 有服务但一台没配
const noMcp = renderHub({ 19: mcpView({ mcp: { ok: true, mcp: false, servers: [] } }) })
checks.push([
  '没有 MCP 服务时说清楚',
  noMcp.text.includes('这个宿主的版本没有 MCP 服务') && noMcp.text.includes('技能页不受影响'),
])
const zeroMcp = renderHub({ 19: mcpView({ mcp: { ok: true, mcp: true, servers: [] } }) })
checks.push([
  '0 台配置给配置文件路径',
  zeroMcp.text.includes('还没有配置 MCP 服务器') && zeroMcp.text.includes('cordis.patch.yml'),
])

// 技能 tab 不受影响：MCP 那段代码不该把技能页的按钮挤掉
const skillsStill = renderHub({ 19: mcpView({ tab: 'skills' }) })
checks.push([
  'MCP 状态不影响技能 tab',
  skillsStill.text.includes('检查更新') && skillsStill.text.includes('补中文') && skillsStill.columns === 5,
])

const openFile = renderHub({
  8: true,
  9: {
    version: '0.2.2',
    features: ['token', 'token-file-first'],
    tokenSource: 'file',
    envToken: 'GITHUB_TOKEN',
    hasTokenFile: true,
    rate: { limit: 5000, remaining: 4999, status: 200 },
  },
})
checks.push(['展开后有输入框', openFile.text.includes('ghp_… 或 github_pat_…')])
checks.push(['展开后有保存/清除/收起', openFile.text.includes('保存') && openFile.text.includes('清除') && openFile.text.includes('收起')])
checks.push(['状态显示文件令牌', openFile.text.includes('当前：本机 token 文件，每小时 5000 次')])
checks.push(['状态显示剩余额度', openFile.text.includes('剩余 4999/5000')])
checks.push(['提示文件优先于环境变量', openFile.text.includes('环境变量 GITHUB_TOKEN 里也有一个')])
checks.push(['提示写到 token 文件', openFile.text.includes('~/.dsh/skills-panel/token')])
checks.push(['叶子组件类名', openFile.classes.has('dsh-token') && openFile.classes.has('dsh-token-row')])
checks.push(['一键生成令牌入口', openFile.text.includes('在 GitHub 生成一个')])
checks.push([
  'classic 链接预勾 public_repo',
  openFile.hrefs.has('https://github.com/settings/tokens/new?scopes=public_repo&description=dsh-skills-panel'),
])
checks.push(['fine-grained 入口', openFile.hrefs.has('https://github.com/settings/personal-access-tokens/new')])
checks.push(['新宿主时保存可用', !openFile.disabled.has('保存')])
checks.push(['按钮带 aria-expanded', openFile.attrs.get('aria-expanded') === 'true'])

const openNone = renderHub({
  8: true,
  9: {
    version: '0.2.2',
    features: ['token'],
    tokenSource: 'none',
    envToken: '',
    hasTokenFile: false,
    rate: { limit: 60, remaining: 12, status: 200 },
  },
})
checks.push(['免登录状态', openNone.text.includes('当前：免登录，每小时 60 次')])

const openRejected = renderHub({
  8: true,
  9: {
    version: '0.2.2',
    features: ['token'],
    tokenSource: 'file',
    envToken: '',
    hasTokenFile: true,
    rate: { limit: 0, remaining: 0, status: 401 },
  },
  12: '已保存，下一次检查就用新令牌。',
})
checks.push(['401 会被写明', openRejected.text.includes('被 GitHub 拒绝（401）')])
checks.push(['保存回执', openRejected.text.includes('已保存，下一次检查就用新令牌。')])

// 老宿主（/info 没有 features）时不能让人白粘一个 token
const openStale = renderHub({ 8: true, 9: { tokenSource: 'env', rate: { limit: 0, remaining: 0, status: 401 } } })
checks.push(['老宿主禁用保存', openStale.disabled.has('保存') && openStale.disabled.has('清除')])

let failed = 0
for (const [name, ok] of checks) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failed += 1
}
if (failed > 0) {
  console.log('rendered text:', openFile.text.slice(0, 1200))
  process.exitCode = 1
}
