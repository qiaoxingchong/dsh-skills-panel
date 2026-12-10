/**
 * Host half of dsh-skills-panel.
 *
 * Scans the machine's skill roots, groups them by the GitHub repo they were
 * installed from (via ~/.agents/.skill-lock.json), answers the Client with that
 * inventory, and can check upstream / update one skill from its repo.
 *
 * No dependency on the workbench: the Client half is a left-sidebar panel page.
 */
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Route namespace. The Client half fetches these absolute paths on the same origin. */
const BASE = '/dsh-skills-panel'
/** A workspace scan plus a lock read costs a directory walk; keep it a few seconds. */
const SCAN_TTL_MS = 5_000
/** How long one repo's head/tree answer is reused inside one check run. */
const GITHUB_TTL_MS = 10 * 60 * 1000
/** Above this many files a skill is not replaced from the UI (same ceiling as the workbench module). */
const BIG_FILE_LIMIT = 2_000
/** Above this a file skips the base64 JSON blob answer and is fetched as raw bytes. */
const LARGE_BLOB = 1_000_000
const SUMMARY_MAX = 46
const TIMEOUT_MS = 15_000
/** What this build can do; the Client checks it to tell "old host" from "broken host". */
const HOST_FEATURES = ['token', 'token-file-first', 'mcp']
/** MCP server names are a tool namespace; the pattern comes from the mcp-client schema. */
const MCP_NAME = /^[A-Za-z0-9_-]{1,32}$/
/** A probe starts a real connection (and possibly a process); keep the answer and the budget bounded. */
const PROBE_TTL_MS = 60_000
const PROBE_TIMEOUT_MS = 15_000
const PROBE_MAX_TOOLS = 512
/** package.json version, so a mismatched Client can say which host it is talking to. */
const PLUGIN_VERSION = (() => {
  try {
    return textOf(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))['version'])
  } catch {
    return ''
  }
})()

export const inject = ['webServer']

const log = (message) => console.log(`[dsh-skills-panel] ${message}`)

/* ── tiny value helpers ─────────────────────────────────────────────── */

const record = (value) => (typeof value === 'object' && value !== null ? value : {})
const textOf = (value) => (typeof value === 'string' ? value.trim() : '')

function listOf(value) {
  return Array.isArray(value) ? value : []
}

function numberAt(raw, key) {
  const value = record(raw)[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function readTextOf(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function isDirAt(path) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function dirsIn(dir) {
  try {
    return readdirSync(dir)
      .filter((name) => !name.startsWith('.') && isDirAt(join(dir, name)))
      .sort()
  } catch {
    return []
  }
}

/** Run `worker` over `items` with at most `limit` in flight, preserving order. */
async function mapLimit(items, limit, worker) {
  const out = new Array(items.length)
  let next = 0
  const run = async () => {
    while (next < items.length) {
      const index = next
      next += 1
      out[index] = await worker(items[index], index)
    }
  }
  const lanes = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: lanes }, () => run()))
  return out
}

function countFiles(dir) {
  let total = 0
  const walk = (current) => {
    if (total > BIG_FILE_LIMIT) return
    let names = []
    try {
      names = readdirSync(current)
    } catch {
      return
    }
    for (const name of names) {
      if (name === 'node_modules' || name === '.git') continue
      const next = join(current, name)
      if (isDirAt(next)) walk(next)
      else total += 1
      if (total > BIG_FILE_LIMIT) return
    }
  }
  walk(dir)
  return total
}

/* ── SKILL.md frontmatter ───────────────────────────────────────────── */

function stripQuotes(raw) {
  const value = raw.trim()
  const quoted = /^(['"])(.*)\1$/.exec(value)
  if (quoted !== null) return (quoted[2] ?? '').trim()
  return value.replace(/\s+#.*$/, '').trim()
}

function frontmatterOf(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => line.trim() === '---')
  const found = new Map()
  if (start >= 0) {
    for (let index = start + 1; index < lines.length; index += 1) {
      const line = lines[index] ?? ''
      if (line.trim() === '---') break
      const top = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line)
      if (top !== null) {
        found.set((top[1] ?? '').toLowerCase(), stripQuotes(top[2] ?? ''))
        continue
      }
      const nested = /^\s+([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line)
      if (nested !== null) {
        const key = (nested[1] ?? '').toLowerCase()
        if (!found.has(key)) found.set(key, stripQuotes(nested[2] ?? ''))
      }
    }
  }
  return {
    name: found.get('name') ?? '',
    description: found.get('description') ?? '',
    version: found.get('version') ?? found.get('metadata.version') ?? '',
  }
}

function shorten(text, max) {
  const flat = text.replace(/\s+/g, ' ').trim()
  const chars = [...flat]
  return chars.length <= max ? flat : `${chars.slice(0, max).join('')}…`
}

/* ── skill roots and the install lock ───────────────────────────────── */

/** Every workspace DSH has ever opened, from the host's own small registry. */
function workspacesOf(home) {
  const text = readTextOf(join(home, '.dsh', 'storages', 'workspace.json'))
  if (text === '') return []
  try {
    const value = record(JSON.parse(text))
    // The store keeps one flat map (id -> { path, title, ... }); tolerate it wrapped in an array.
    const table = record(value['tables'])['workspaces']
    const blocks = Array.isArray(table) ? table : [table]
    const found = []
    for (const block of blocks) {
      for (const one of Object.values(record(block))) {
        const entry = record(one)
        const path = textOf(entry['path'])
        if (path === '' || !isDirAt(path)) continue
        found.push({ path, title: textOf(entry['title']) || path })
      }
    }
    return found
  } catch (error) {
    log(`workspace.json cannot be read: ${error?.message ?? error}`)
    return []
  }
}

/**
 * The skill roots to scan, each with where it sits: the user level, the page's own
 * workspace, or — with scope 'all' — every workspace DSH has on record.
 */
function rootsOf(home, workspace, scope) {
  const roots = [
    { path: join(home, '.agents', 'skills'), kind: 'user', title: '' },
    { path: join(home, '.dsh', 'skills'), kind: 'user', title: '' },
  ]
  if (workspace !== '') {
    roots.push({ path: join(workspace, '.dsh', 'skills'), kind: 'workspace', title: workspace })
    roots.push({ path: join(workspace, '.agents', 'skills'), kind: 'workspace', title: workspace })
  }
  if (scope === 'all') {
    for (const one of workspacesOf(home)) {
      if (one.path === workspace) continue
      roots.push({ path: join(one.path, '.dsh', 'skills'), kind: 'workspace', title: one.title })
      roots.push({ path: join(one.path, '.agents', 'skills'), kind: 'workspace', title: one.title })
    }
  }
  return roots.filter((root) => isDirAt(root.path))
}

function scanSkills(home, workspace, scope) {
  const roots = rootsOf(home, workspace, scope)
  const skills = []
  const seen = new Set()
  for (const root of roots) {
    for (const name of dirsIn(root.path)) {
      const dir = join(root.path, name)
      if (!existsSync(join(dir, 'SKILL.md'))) continue
      const meta = frontmatterOf(readTextOf(join(dir, 'SKILL.md')))
      const slug = meta.name !== '' ? meta.name : name
      if (seen.has(slug)) continue
      seen.add(slug)
      skills.push({
        slug,
        dir,
        summary: shorten(meta.description, SUMMARY_MAX),
        description: meta.description,
        version: meta.version,
        locationKind: root.kind,
        location: root.kind === 'workspace' ? root.title : '',
        rootPath: root.path,
      })
    }
  }
  return { skills, roots: roots.map((root) => root.path), places: roots }
}

function repoPartsOf(source) {
  const clean = source
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\.git$/i, '')
  const parts = clean.split('/').filter((one) => one !== '')
  if (parts.length < 2) return undefined
  return { owner: parts[0] ?? '', repo: parts[1] ?? '' }
}

function lockPathOf(home) {
  return join(home, '.agents', '.skill-lock.json')
}

function readLockFile(home) {
  const text = readTextOf(lockPathOf(home))
  if (text === '') return undefined
  try {
    const value = record(JSON.parse(text))
    const skills = value['skills']
    if (typeof skills !== 'object' || skills === null) return undefined
    return { raw: value, skills: record(skills) }
  } catch {
    return undefined
  }
}

function lockMapOf(home) {
  const file = readLockFile(home)
  const map = new Map()
  if (file === undefined) return map
  for (const [slug, value] of Object.entries(file.skills)) {
    const entry = record(value)
    const parts = repoPartsOf(textOf(entry['source']) || textOf(entry['sourceUrl']))
    const skillPath = textOf(entry['skillPath'])
    if (parts === undefined || skillPath === '') continue
    map.set(slug, {
      owner: parts.owner,
      repo: parts.repo,
      ref: textOf(entry['ref']),
      skillPath,
      folderHash: textOf(entry['skillFolderHash']),
      commit: textOf(entry['commit']),
      updatedAt: textOf(entry['updatedAt']).slice(0, 10),
    })
  }
  return map
}

const repoLabelOf = (owner, repo) => `${owner}/${repo}`
const repoUrlOf = (owner, repo) => `https://github.com/${owner}/${repo}`
const folderOf = (skillPath) => {
  const clean = skillPath.replace(/\\/g, '/').replace(/^\/+/, '')
  const cut = clean.lastIndexOf('/')
  return cut <= 0 ? '' : clean.slice(0, cut)
}

/* ── status cache on disk (so a page reload keeps the last verdict) ──── */

function statePathOf(home) {
  return join(home, '.dsh', 'skills-panel', 'status.json')
}

function clientPathOf(home) {
  return join(home, '.dsh', 'skills-panel', 'client.json')
}

function tokenPathOf(home) {
  return join(home, '.dsh', 'skills-panel', 'token')
}

function readClientNote(home) {
  const text = readTextOf(clientPathOf(home))
  if (text === '') return undefined
  try {
    return record(JSON.parse(text))
  } catch {
    return undefined
  }
}

function writeClientNote(home, value) {
  try {
    const path = clientPathOf(home)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  } catch (error) {
    log(`cannot save the client note: ${error?.message ?? error}`)
  }
}

/**
 * Hand the label table to a text editor.
 *
 * It used to go through `cmd /c start <file>`, which opens nothing here: this machine has no
 * association for `.json` (`assoc .json` answers "File association not found"), so `start`
 * can only raise the "how do you want to open this" chooser — and a detached, hidden process
 * swallows even that. Notepad is always present and is what editing this side-car file needs,
 * so the window appears the moment the button is pressed.
 */
function openTarget(home, target) {
  if (target !== 'labels') throw new Error('unknown-target')
  const panelDir = join(home, '.dsh', 'skills-panel')
  const path = join(panelDir, 'labels.json')
  if (!existsSync(path)) {
    mkdirSync(panelDir, { recursive: true })
    writeFileSync(path, `${JSON.stringify({ version: 1, labels: {} }, null, 2)}\n`, 'utf8')
  }
  const fallback = () => {
    try {
      spawn('explorer', [path], { detached: true, stdio: 'ignore' }).unref()
    } catch (error) {
      log(`cannot open ${path}: ${error?.message ?? error}`)
    }
  }
  try {
    // `error` fires asynchronously when the editor binary is missing, hence the fallback there.
    const child = spawn('notepad', [path], { detached: true, stdio: 'ignore' })
    child.on('error', fallback)
    child.unref()
  } catch {
    fallback()
  }
  return path
}

function readStatusCache(home) {
  const text = readTextOf(statePathOf(home))
  if (text === '') return { at: '', statuses: {} }
  try {
    const value = record(JSON.parse(text))
    return { at: textOf(value['at']), statuses: record(value['statuses']) }
  } catch {
    return { at: '', statuses: {} }
  }
}

function writeStatusCache(home, value) {
  try {
    const path = statePathOf(home)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  } catch (error) {
    log(`cannot save the check result: ${error?.message ?? error}`)
  }
}

/* ── GitHub reads ───────────────────────────────────────────────────── */

/** Which environment variable carries a token, if any. Only used for the panel's hint. */
function envTokenName() {
  if (textOf(process.env['GITHUB_TOKEN']) !== '') return 'GITHUB_TOKEN'
  if (textOf(process.env['GH_TOKEN']) !== '') return 'GH_TOKEN'
  return ''
}

function githubToken() {
  // The file wins: it is the one someone typed into the panel, and the running host keeps the
  // environment it was launched with — so this is the only source that can be fixed without a
  // restart. An environment token is the fallback, not the override.
  const text = readTextOf(tokenPathOf(homedir()))
  const line = text.split(/\r?\n/).map((one) => one.trim()).find((one) => one !== '') ?? ''
  if (line !== '') return { token: line, source: 'file' }
  const fromEnv = textOf(process.env['GITHUB_TOKEN']) || textOf(process.env['GH_TOKEN'])
  if (fromEnv !== '') return { token: fromEnv, source: 'env' }
  return { token: '', source: 'none' }
}

/** The token file is a credential: only this user may read it. */
function hardenTokenFile(path) {
  try {
    if (process.platform === 'win32') {
      const user = textOf(process.env['USERNAME'])
      const grant = user === '' ? [] : ['/grant:r', `${user}:F`]
      execFileSync('icacls', [path, '/inheritance:r', ...grant], { stdio: 'ignore', windowsHide: true })
    } else {
      chmodSync(path, 0o600)
    }
  } catch (error) {
    log(`cannot tighten the token file: ${error?.message ?? error}`)
  }
}

/** `''` clears the file, falling back to the environment token (if any). */
function saveTokenFile(value) {
  const path = tokenPathOf(homedir())
  if (value === '') {
    try {
      rmSync(path, { force: true })
    } catch (error) {
      log(`cannot clear the token file: ${error?.message ?? error}`)
    }
    return
  }
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${value}\n`, { encoding: 'utf8', mode: 0o600 })
  hardenTokenFile(path)
}

/** What the GitHub calls currently use and how much quota is left. Never returns the token. */
async function rateInfo() {
  const auth = githubToken()
  const answer = await readJson('https://api.github.com/rate_limit')
  const core = answer.ok ? record(record(answer.value)['resources'])['core'] : undefined
  return {
    version: PLUGIN_VERSION,
    features: HOST_FEATURES,
    tokenSource: auth.source,
    envToken: envTokenName(),
    hasTokenFile: existsSync(tokenPathOf(homedir())),
    rate: {
      limit: answer.ok ? numberAt(core, 'limit') : 0,
      remaining: answer.ok ? numberAt(core, 'remaining') : 0,
      status: answer.ok ? 200 : typeof answer.status === 'number' ? answer.status : 0,
    },
  }
}

async function readJson(url) {
  const auth = githubToken().token
  try {
    const response = await fetch(url, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'dsh-skills-panel',
        ...(auth === '' ? {} : { authorization: `Bearer ${auth}` }),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return { ok: false, status: response.status }
    return { ok: true, value: await response.json() }
  } catch (error) {
    return { ok: false, message: String(error?.message ?? error) }
  }
}

function treeIndexOf(raw) {
  const list = record(raw)['tree']
  if (!Array.isArray(list)) return undefined
  const index = new Map()
  for (const one of list) {
    const value = record(one)
    const path = textOf(value['path'])
    const sha = textOf(value['sha'])
    if (path === '' || sha === '') continue
    const size = typeof value['size'] === 'number' ? value['size'] : undefined
    index.set(path, { sha, type: textOf(value['type']), ...(size === undefined ? {} : { size }) })
  }
  return index
}

function filesUnder(index, folder) {
  const prefix = folder === '' ? '' : `${folder}/`
  const files = []
  for (const [path, entry] of index) {
    if (entry.type !== 'blob') continue
    if (!path.startsWith(prefix)) continue
    const rel = path.slice(prefix.length)
    if (rel === '') continue
    files.push({ path, rel, sha: entry.sha, size: typeof entry.size === 'number' ? entry.size : 0 })
  }
  return files.sort((left, right) => left.rel.localeCompare(right.rel))
}

/** One repo's head commit + recursive tree, reused inside a single run. */
async function repoFace(cache, owner, repo) {
  const key = `${owner}/${repo}`
  const now = Date.now()
  const hit = cache.get(key)
  if (hit !== undefined && now - hit.at < GITHUB_TTL_MS) return hit
  const head = await readJson(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`)
  if (!head.ok) return { at: now, error: 'head', status: head.status }
  const list = record(head.value)['commits'] ?? head.value
  const first = Array.isArray(list) ? list[0] : list
  const sha = textOf(record(first)['sha'])
  if (sha === '') return { at: now, error: 'head' }
  const rootTree = textOf(record(record(record(first)['commit'])['tree'])['sha'])
  const tree = await readJson(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(sha)}?recursive=1`,
  )
  if (!tree.ok) return { at: now, error: 'tree', status: tree.status }
  const index = treeIndexOf(tree.value)
  if (index === undefined) return { at: now, error: 'tree' }
  const face = { at: now, head: sha, root: rootTree, tree: index }
  cache.set(key, face)
  return face
}

/** fresh = the folder hash still matches; stale = upstream moved; unread = not answered. */
async function verdictOf(cache, entry) {
  const face = await repoFace(cache, entry.owner, entry.repo)
  if (face.error !== undefined) {
    return {
      status: 'unread',
      why: face.error === 'head' ? '仓库没读到' : '文件树没读到',
      httpStatus: typeof face.status === 'number' ? face.status : 0,
    }
  }
  const folder = folderOf(entry.skillPath)
  // A lock entry either points at a folder in the repo or at the repo root (skillPath = SKILL.md);
  // the installer records the folder tree sha, or the root tree sha for the latter.
  const folderSha = folder === '' ? face.root : face.tree.get(folder)?.sha
  if (folderSha === undefined || folderSha === '') return { status: 'unread', why: '仓库里找不到这个技能目录' }
  if (entry.folderHash !== '') return { status: entry.folderHash === folderSha ? 'fresh' : 'stale' }
  // No recorded folder hash: compare the installed commit with the head commit instead.
  if (entry.commit !== '') return { status: entry.commit === face.head ? 'fresh' : 'stale' }
  return { status: 'unread', why: '没有可对比的版本记录' }
}

/* ── the inventory the Client renders ───────────────────────────────── */

function orderOf(group) {
  if (group === 'github') return 0
  return 1
}

/* ── display-only Chinese labels ─────────────────────────────────────
 * A side-car map (`labels.json`) so the panel can show Chinese on hover
 * without editing one byte of SKILL.md. Keys are skill slugs; a value is
 * either `{ name, description }` or a bare description string.
 */

function labelsPathOf(home) {
  return join(home, '.dsh', 'skills-panel', 'labels.json')
}

function hasCjk(text) {
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(text)
}

function readLabels(home) {
  const text = readTextOf(labelsPathOf(home))
  if (text === '') return {}
  try {
    const value = record(JSON.parse(text))
    const source = record(value['labels'] ?? value)
    const map = {}
    for (const [slug, raw] of Object.entries(source)) {
      if (slug === '' || slug === 'version') continue
      const one = record(raw)
      const name = textOf(one['name'])
      const description =
        textOf(one['description'] ?? one['zh'] ?? one['zhDescription']) || (typeof raw === 'string' ? textOf(raw) : '')
      if (name === '' && description === '') continue
      map[slug] = { name, description }
    }
    return map
  } catch (error) {
    log(`labels.json cannot be read: ${error?.message ?? error}`)
    return {}
  }
}

/**
 * One skill folder as `~/...`, so the panel can show where a skill actually lives without
 * printing the whole drive path. A folder outside the home tree is left absolute.
 */
function shortPathOf(home, path) {
  const clean = String(path).replace(/\\/g, '/')
  const root = String(home).replace(/\\/g, '/').replace(/\/+$/, '')
  if (root !== '' && clean.toLowerCase().startsWith(`${root.toLowerCase()}/`)) {
    return `~/${clean.slice(root.length + 1)}`
  }
  return clean
}

/** The hover text: an explicit label first, else a description that is already Chinese. */
function zhOf(skill, labels) {
  const explicit = labels[skill.slug]
  if (explicit !== undefined) return { name: explicit.name, description: explicit.description, source: 'labels' }
  if (hasCjk(skill.description)) return { name: '', description: skill.description, source: 'frontmatter' }
  return undefined
}

/* ── auto-translation for skills the label table does not cover yet ──
 * Uses the profile's default model through the Host `llm` service, so a skill
 * that was installed after the last pass gets a Chinese label on the next check
 * without the user writing anything. Results are cached in labels.json.
 */

const TRANSLATE_BATCH = 25
const TRANSLATE_TIMEOUT_MS = 90_000

function selectionOf(ctx) {
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    const provider = textOf(selection?.provider)
    const model = textOf(selection?.model)
    if (provider === '' || model === '') return undefined
    const effort = textOf(selection?.reasoningEffort)
    return { provider, model, ...(effort === '' ? {} : { reasoningEffort: effort }) }
  } catch {
    return undefined
  }
}

function jsonBodyOf(text) {
  const clean = text.replace(/```[a-z]*/gi, '').trim()
  const start = clean.indexOf('{')
  const end = clean.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  try {
    return record(JSON.parse(clean.slice(start, end + 1)))
  } catch {
    return undefined
  }
}

function writeLabels(home, additions) {
  const path = labelsPathOf(home)
  let doc = { version: 1, labels: {} }
  const text = readTextOf(path)
  if (text !== '') {
    try {
      const raw = record(JSON.parse(text))
      doc = { ...raw, labels: { ...record(raw['labels'] ?? raw) } }
    } catch {}
  }
  const labels = record(doc['labels'])
  for (const [slug, value] of Object.entries(additions)) labels[slug] = value
  doc['labels'] = labels
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
}

async function askModel(llm, selection, batch) {
  const lines = batch.map((skill) => `${skill.slug}\t${shorten(skill.description, 400)}`).join('\n')
  const system =
    '你是软件技能库的本地化助手。把英文技能翻译成简体中文：name 是 2 到 6 个字的名词短语，description 是一句不超过 40 字的说明，保留专有名词。只输出严格 JSON，不要解释，不要代码围栏。'
  const question = [
    '下面每行是「slug<TAB>英文描述」。请翻译，输出 JSON：',
    '{"<slug>": {"name": "中文名", "description": "中文说明"}}',
    '只翻译列出的 slug，不要增删：',
    '',
    lines,
  ].join('\n')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS)
  let text = ''
  try {
    for await (const chunk of llm.stream({
      provider: selection.provider,
      model: selection.model,
      ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: question }] }],
      temperature: 0,
      maxTokens: 3000,
      signal: controller.signal,
    })) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
    }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) }
  } finally {
    clearTimeout(timer)
  }
  const body = jsonBodyOf(text != '' ? text : '')
  if (body === undefined) return { ok: false, error: '模型没有返回可解析的 JSON' }
  return { ok: true, body }
}

/**
 * Translate every skill whose label is missing. Returns what happened so the
 * panel can say it, and never throws: a failed translation must not break a check.
 */
async function translateMissing(ctx, home, workspace, scope) {
  const scan = scanSkills(home, workspace, scope)
  const labels = readLabels(home)
  const missing = scan.skills.filter(
    (skill) => labels[skill.slug] === undefined && skill.description !== '' && !hasCjk(skill.description),
  )
  if (missing.length === 0) return { ok: true, translated: 0, pending: 0 }
  const llm = ctx.get('llm')
  if (llm === undefined || llm === null || typeof llm.stream !== 'function') {
    return { ok: false, translated: 0, pending: missing.length, error: '这次没有可用的模型服务' }
  }
  const selection = selectionOf(ctx)
  if (selection === undefined) {
    return { ok: false, translated: 0, pending: missing.length, error: '没有读到默认模型' }
  }
  const batch = missing.slice(0, TRANSLATE_BATCH)
  const answer = await askModel(llm, selection, batch)
  if (!answer.ok) {
    return { ok: false, translated: 0, pending: missing.length, error: answer.error ?? '翻译失败' }
  }
  const additions = {}
  for (const skill of batch) {
    const one = record(answer.body[skill.slug])
    const name = textOf(one['name'])
    const description = textOf(one['description'])
    if (name === '' && description === '') continue
    additions[skill.slug] = { name, description }
  }
  const translated = Object.keys(additions).length
  if (translated > 0) {
    try {
      writeLabels(home, additions)
    } catch (error) {
      return { ok: false, translated: 0, pending: missing.length, error: `标签写入失败：${String(error?.message ?? error)}` }
    }
  }
  return { ok: translated > 0, translated, pending: missing.length - translated, model: `${selection.provider}/${selection.model}` }
}

function buildState(home, workspace, scope) {
  const scan = scanSkills(home, workspace, scope)
  const lock = lockMapOf(home)
  const cache = readStatusCache(home)
  const labels = readLabels(home)
  const groups = new Map()
  const items = []
  for (const skill of scan.skills) {
    const entry = lock.get(skill.slug)
    const cached = record(cache.statuses[skill.slug])
    const group = entry === undefined ? 'local' : 'github'
    const key = entry === undefined ? 'local' : `repo:${repoLabelOf(entry.owner, entry.repo).toLowerCase()}`
    const label = entry === undefined ? '' : repoLabelOf(entry.owner, entry.repo)
    const repoUrl = entry === undefined ? '' : repoUrlOf(entry.owner, entry.repo)
    const status = entry === undefined ? 'local' : textOf(cached['status']) || 'unknown'
    const zh = zhOf(skill, labels)
    const row = {
      slug: skill.slug,
      summary: skill.summary,
      description: skill.description,
      version: skill.version,
      status,
      group,
      repoLabel: label,
      repoUrl,
      localPath: skill.dir,
      locationKind: skill.locationKind,
      location: skill.location,
      updatedAt: entry === undefined ? '' : (entry.updatedAt ?? ''),
      ...(zh === undefined ? {} : { zh }),
      ...(textOf(cached['why']) === '' ? {} : { note: textOf(cached['why']) }),
    }
    items.push(row)
    const bucket = groups.get(key) ?? { key, label, repoUrl, order: orderOf(group), items: [] }
    bucket.items.push({
      slug: row.slug,
      summary: row.summary,
      version: row.version,
      status: row.status,
      root: skill.rootPath,
      rootLabel: shortPathOf(home, skill.rootPath),
      locationKind: row.locationKind,
      location: row.location,
      updatedAt: row.updatedAt,
      ...(zh === undefined ? {} : { zh }),
      ...(row.note === undefined ? {} : { note: row.note }),
    })
    groups.set(key, bucket)
  }
  const sorted = [...groups.values()].sort(
    (left, right) =>
      left.order - right.order || right.items.length - left.items.length || left.key.localeCompare(right.key),
  )
  const updates = items.filter((row) => row.status === 'stale').length
  return {
    ok: true,
    roots: scan.roots,
    places: scan.places.map((place) => ({
      path: place.path,
      kind: place.kind,
      title: place.title,
      // 面板的路径下拉直接显示这一串，不用把盘符路径摊在脸上。
      label: shortPathOf(home, place.path),
    })),
    scope: scope === 'all' ? 'all' : 'workspace',
    total: items.length,
    updates,
    checkedAt: cache.at,
    groups: sorted.map((group) => ({
      key: group.key,
      label: group.label,
      repoUrl: group.repoUrl,
      count: group.items.length,
      items: group.items,
    })),
  }
}

/** Network check for every repo-locked skill; the answer is cached on disk. */
async function checkAll(ctx, home, workspace, options) {
  const scope = textOf(options?.scope)
  const scan = scanSkills(home, workspace, scope)
  const lock = lockMapOf(home)
  const cache = new Map()
  const statuses = {}
  let limited = false
  let rejected = false
  for (const skill of scan.skills) {
    const entry = lock.get(skill.slug)
    if (entry === undefined) continue
    const verdict = await verdictOf(cache, entry)
    statuses[skill.slug] = { status: verdict.status, ...(verdict.why === undefined ? {} : { why: verdict.why }) }
    if (verdict.status !== 'unread') continue
    if (verdict.httpStatus === 401) rejected = true
    else if (verdict.httpStatus === 403 || verdict.httpStatus === 429) limited = true
  }
  writeStatusCache(home, { at: new Date().toISOString(), statuses })
  const notes = []
  if (rejected) notes.push('GitHub 说这个令牌无效（401），没读到的先按「未检查」显示。点「GitHub 令牌」换一个，或清除后按免登录每小时 60 次跑。')
  else if (limited) notes.push('GitHub 接口这次没读完（免登录每小时 60 次），没读到的先按「未检查」显示。点「GitHub 令牌」填一个 token 可以升到每小时 5000 次。')
  let translation
  if (options?.translate !== false) {
    translation = await translateMissing(ctx, home, workspace, scope).catch((error) => ({
      ok: false,
      translated: 0,
      pending: 0,
      error: String(error?.message ?? error),
    }))
    if (translation.translated > 0) notes.push(`已自动补 ${translation.translated} 条中文标签。`)
    if (translation.ok === false && translation.error !== undefined) {
      notes.push(`有 ${translation.pending} 个技能还没有中文标签（自动翻译失败：${translation.error}）。`)
    } else if (translation.pending > 0) {
      notes.push(`还有 ${translation.pending} 个技能没翻完，下次检查继续。`)
    }
  }
  const state = buildState(home, workspace, scope)
  return {
    ...state,
    ...(translation === undefined ? {} : { translation }),
    ...(notes.length === 0 ? {} : { note: notes.join(' ') }),
  }
}

/* ── one-click update from the GitHub repo ──────────────────────────── */

/**
 * One blob body from the GitHub JSON answer. An empty file is normal (git's
 * e69de29 blob, size 0, `content: ""`); `encoding: "none"` is GitHub refusing
 * to inline a body, which only happens for very large files.
 */
function decodeBlob(raw) {
  const value = record(raw)
  const encoding = textOf(value['encoding']) || 'base64'
  const content = typeof value['content'] === 'string' ? value['content'] : undefined
  const size = typeof value['size'] === 'number' ? value['size'] : undefined
  if (size === 0) return { ok: true, body: Buffer.alloc(0) }
  if (encoding === 'none') return { ok: false, why: '文件太大，GitHub 不直接给内容' }
  if (content === undefined) return { ok: false, why: '响应里没有内容' }
  if (content.trim() === '') return { ok: true, body: Buffer.alloc(0) }
  if (encoding !== 'base64') return { ok: false, why: `不认识的编码 ${encoding}` }
  try {
    return { ok: true, body: Buffer.from(content.replace(/\s+/g, ''), 'base64') }
  } catch {
    return { ok: false, why: 'base64 解码失败' }
  }
}

/** Raw bytes for one repo file; used for big files where base64 JSON is slow. */
async function readBytes(url, timeoutMs = 180_000) {
  const auth = githubToken().token
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'dsh-skills-panel', ...(auth === '' ? {} : { authorization: `Bearer ${auth}` }) },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return { ok: false, status: response.status }
    return { ok: true, body: Buffer.from(await response.arrayBuffer()) }
  } catch (error) {
    return { ok: false, message: String(error?.message ?? error) }
  }
}

async function applyUpdates(home, workspace, slugs, scope) {
  const scan = scanSkills(home, workspace, scope)
  const lock = lockMapOf(home)
  const lockFile = readLockFile(home)
  const statusCache = readStatusCache(home)
  const wanted = new Set(slugs.filter((one) => typeof one === 'string' && one !== ''))
  const picked =
    wanted.size === 0
      ? scan.skills.filter((skill) => textOf(record(statusCache.statuses[skill.slug])['status']) === 'stale')
      : scan.skills.filter((skill) => wanted.has(skill.slug))
  const cache = new Map()
  const changed = []
  const skipped = []
  for (const skill of picked) {
    const entry = lock.get(skill.slug)
    if (entry === undefined) {
      skipped.push({ slug: skill.slug, why: '没有登记 GitHub 来源' })
      continue
    }
    const size = countFiles(skill.dir)
    if (size > BIG_FILE_LIMIT) {
      skipped.push({ slug: skill.slug, why: `文件太多（${size} 个），建议在技能管理器里重装` })
      continue
    }
    cache.delete(`${entry.owner}/${entry.repo}`)
    const face = await repoFace(cache, entry.owner, entry.repo)
    if (face.error !== undefined) {
      skipped.push({ slug: skill.slug, why: '这次没读到仓库（网络或限流）' })
      continue
    }
    const folder = folderOf(entry.skillPath)
    // A root-level skill (skillPath = SKILL.md) only refreshes the files it already has, so an
    // update never drops the whole repo into the skill folder.
    const files =
      folder === ''
        ? filesUnder(face.tree, folder).filter((one) => existsSync(join(skill.dir, one.rel)))
        : filesUnder(face.tree, folder)
    if (files.length === 0) {
      skipped.push({ slug: skill.slug, why: '仓库里这个目录已经没有文件了' })
      continue
    }
    // A test-fixture-heavy skill can hold hundreds of files; fetching them one
    // after another turns one update into minutes, so keep a few in flight.
    // Big files skip the base64 JSON answer and come down as raw bytes.
    const fetched = await mapLimit(files, 6, async (file) => {
      if (file.size > LARGE_BLOB) {
        const raw = await readBytes(
          `https://raw.githubusercontent.com/${entry.owner}/${entry.repo}/${face.head}/${encodeURI(file.path)}`,
        )
        if (raw.ok !== true) {
          return { rel: file.rel, error: typeof raw.status === 'number' ? `HTTP ${raw.status}` : (raw.message ?? '下载失败') }
        }
        return { rel: file.rel, body: raw.body }
      }
      const answer = await readJson(`https://api.github.com/repos/${entry.owner}/${entry.repo}/git/blobs/${file.sha}`)
      if (!answer.ok) return { rel: file.rel, error: `HTTP ${String(answer.status ?? '?')}` }
      const decoded = decodeBlob(answer.value)
      if (decoded.ok !== true) return { rel: file.rel, error: decoded.why }
      return { rel: file.rel, body: decoded.body }
    })
    const failed = fetched.find((one) => one.error !== undefined)
    if (failed !== undefined) {
      skipped.push({ slug: skill.slug, why: `有一个文件没下载到：${failed.rel}（${failed.error}）` })
      continue
    }
    const blobs = fetched
    try {
      for (const blob of blobs) {
        const target = join(skill.dir, blob.rel)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, blob.body)
      }
    } catch (error) {
      skipped.push({ slug: skill.slug, why: `写文件失败：${String(error?.message ?? error)}` })
      continue
    }
    if (lockFile !== undefined) {
      const bag = record(lockFile.skills[skill.slug])
      if (Object.keys(bag).length > 0) {
        bag['commit'] = face.head
        bag['skillFolderHash'] = (folder === '' ? face.root : face.tree.get(folder)?.sha) ?? bag['skillFolderHash']
        bag['updatedAt'] = new Date().toISOString()
        lockFile.skills[skill.slug] = bag
      }
    }
    changed.push(skill.slug)
  }
  if (changed.length > 0 && lockFile !== undefined) {
    try {
      writeFileSync(lockPathOf(home), `${JSON.stringify(lockFile.raw, null, 2)}\n`, 'utf8')
    } catch {
      skipped.push({ slug: '*', why: '技能换了新版，但登记文件没写回去' })
    }
  }
  if (changed.length > 0) {
    // What just landed on disk *is* the upstream head we compared against, so those rows are
    // "最新" right away — no extra check, no "未检查" in between. The next check re-verifies
    // against GitHub and flips them back to stale if upstream moved in the meantime.
    const next = { ...statusCache, statuses: { ...statusCache.statuses } }
    for (const slug of changed) next.statuses[slug] = { status: 'fresh', why: '刚更新到上游最新' }
    writeStatusCache(home, next)
  }
  const parts = []
  parts.push(changed.length === 0 ? '没有更新任何技能' : `更新了 ${changed.length} 个：${changed.join('、')}`)
  if (skipped.length > 0) parts.push(`没动的 ${skipped.length} 个：${skipped.map((one) => `${one.slug}（${one.why}）`).join('；')}`)
  return {
    ok: changed.length > 0,
    text: parts.join('。'),
    changed,
    skipped,
    state: buildState(home, workspace, scope),
  }
}

/* ── MCP 服务器：只读视图（读 mcpManager，不碰它的配置） ──────────────
 * 这里的每一样东西都来自宿主自己的管理面：`list()` 给运行时状态，`probe()` 给
 * 一次性连接的工具清单。传输方式、命令、env 属于别人的插件配置，拿它们得去解析
 * profile 的 YAML patch —— 那既脆弱又越界，所以这一版不显示。
 */

/** The mcp-manager service, if this Host has one. Resolved per request: a hard `inject` would
 * take the whole plugin (skills included) down on a Host that predates the service. */
function mcpManagerOf(ctx) {
  try {
    const service = ctx.get('mcpManager')
    if (service === null || service === undefined) return undefined
    return typeof service === 'object' ? service : undefined
  } catch {
    return undefined
  }
}

const MCP_STATES = new Set(['connecting', 'connected', 'reconnecting', 'waiting-credentials', 'failed', 'disabled'])

function mcpServerOf(raw) {
  const one = record(raw)
  const status = record(one['status'])
  const state = textOf(status['state'])
  const known = MCP_STATES.has(state)
  const connected = state === 'connected'
  const since = connected ? textOf(status['connectedAt']) : ''
  return {
    name: textOf(one['name']),
    configured: one['configured'] === true,
    state: known ? state : 'unknown',
    ...(connected ? { toolCount: numberAt(status, 'toolCount') } : {}),
    ...(state === 'reconnecting' ? { attempt: numberAt(status, 'attempt') } : {}),
    ...(state === 'failed' ? { reason: textOf(status['reason']) || 'load' } : {}),
    ...(since === '' ? {} : { since }),
  }
}

function mcpServersOf(manager) {
  try {
    return listOf(manager.list()).map(mcpServerOf).filter((one) => one.name !== '')
  } catch (error) {
    throw new Error(`读 MCP 状态失败：${String(error?.message ?? error)}`)
  }
}

/** 工具表里 MCP 工具的名字：`mcp__<服务器>__<工具>`。 */
const MCP_TOOL = /^mcp__([A-Za-z0-9_-]{1,32})__(.+)$/
/** 一台服务器的工具清单最多回这么多名字；再多只报数量。 */
const MCP_TOOL_MAX = 200

/**
 * 工具表才是真相：MCP 客户端把工具注册成 `mcp__<服务器>__<工具>`，不管这条服务器是
 * `mcp-manager` 管的，还是某条裸 `dsh-mcp-client` 行挂的 —— 后者不会出现在
 * `mcpManager.list()` 里（它只管自己挂的那些）。这台机器上三台全是后者。
 */
function mcpToolsOf(ctx) {
  const found = new Map()
  let service
  try {
    service = ctx.get('tools')
  } catch {
    return found
  }
  if (service === undefined || service === null || typeof service.view !== 'function') return found
  let view
  try {
    view = record(service.view(undefined))
  } catch {
    return found
  }
  const visible = view['visible']
  const names = visible instanceof Map ? [...visible.keys()] : Object.keys(record(visible))
  for (const name of names) {
    if (typeof name !== 'string') continue
    const hit = MCP_TOOL.exec(name)
    if (hit === null) continue
    const server = hit[1] ?? ''
    if (server === '') continue
    const bag = found.get(server) ?? []
    bag.push(hit[2] ?? '')
    found.set(server, bag)
  }
  for (const [server, bag] of found) found.set(server, bag.sort((left, right) => left.localeCompare(right)))
  return found
}

function mcpPayload(ctx) {
  const manager = mcpManagerOf(ctx)
  const managerOk = manager !== undefined && typeof manager.list === 'function'
  let managed = []
  if (managerOk) {
    try {
      managed = mcpServersOf(manager)
    } catch (error) {
      return { ok: false, mcp: true, servers: [], message: String(error?.message ?? error) }
    }
  }
  const byTools = mcpToolsOf(ctx)
  const byManager = new Map(managed.map((one) => [one.name, one]))
  const names = new Set([...byManager.keys(), ...byTools.keys()])
  const servers = [...names].sort().map((name) => {
    const known = byManager.get(name)
    const tools = byTools.get(name) ?? []
    // 管理器认识就信它的状态；否则"工具表里有它"本身就是已连接。
    const state = known !== undefined ? known.state : tools.length > 0 ? 'connected' : 'unknown'
    return {
      name,
      source: known === undefined ? 'tools' : tools.length > 0 ? 'both' : 'manager',
      ...(known === undefined ? {} : { configured: known.configured }),
      state,
      ...(state === 'connected' ? { toolCount: known?.toolCount ?? tools.length } : {}),
      ...(known?.since === undefined ? {} : { since: known.since }),
      ...(known?.attempt === undefined ? {} : { attempt: known.attempt }),
      ...(known?.reason === undefined ? {} : { reason: known.reason }),
      tools: tools.slice(0, MCP_TOOL_MAX),
      truncated: tools.length > MCP_TOOL_MAX,
      ...(tools.length > MCP_TOOL_MAX ? { toolNames: tools.length } : {}),
    }
  })
  return {
    ok: true,
    mcp: managerOk || byTools.size > 0,
    servers,
    ...(managerOk || byTools.size > 0 ? { at: new Date().toISOString() } : {}),
  }
}

/** name -> { at, value } | { at, promise }; the promise half keeps a double click from
 * starting two connections, the value half keeps a quick re-open from starting a third. */
const probeCache = new Map()

function toProbeAnswer(raw) {
  const answer = record(raw)
  const info = record(answer['serverInfo'])
  const ok = answer['ok'] === true
  return {
    ok,
    ...(ok
      ? { tools: listOf(answer['toolNames']).filter((one) => typeof one === 'string') }
      : { error: textOf(answer['message']) || '探针没有连上' }),
    truncated: answer['truncated'] === true,
    durationMs: numberAt(answer, 'durationMs'),
    ...(textOf(info['name']) === '' && textOf(info['version']) === ''
      ? {}
      : { serverInfo: { name: textOf(info['name']), version: textOf(info['version']) } }),
  }
}

async function probePayload(ctx, manager, name) {
  const now = Date.now()
  const hit = probeCache.get(name)
  if (hit !== undefined && hit.value !== undefined && now - hit.at < PROBE_TTL_MS) return { ...hit.value, cached: true }
  if (hit !== undefined && hit.promise !== undefined) return hit.promise
  const run = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
    let answer
    try {
      answer = toProbeAnswer(
        await manager.probe(name, {
          signal: controller.signal,
          timeoutMs: PROBE_TIMEOUT_MS,
          maxToolNames: PROBE_MAX_TOOLS,
        }),
      )
    } catch (error) {
      answer = { ok: false, error: String(error?.message ?? error) }
    } finally {
      clearTimeout(timer)
    }
    probeCache.set(name, { at: Date.now(), value: answer })
    return answer
  })()
  probeCache.set(name, { at: now, promise: run })
  return run
}

/* ── HTTP plumbing ──────────────────────────────────────────────────── */

function sendJson(res, status, value) {
  try {
    const body = JSON.stringify(value)
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(body)
  } catch (error) {
    log(`cannot answer: ${error?.message ?? error}`)
    try {
      res.statusCode = 500
      res.end('{"ok":false}')
    } catch {}
  }
}

function methodOf(req) {
  return String(req?.method ?? 'GET').toUpperCase()
}

function queryOf(req) {
  try {
    return new URL(String(req?.url ?? '/'), 'http://localhost').searchParams
  } catch {
    return new URLSearchParams()
  }
}

/**
 * The two write routes must not be reachable by a drive-by request from an ordinary web page:
 * a custom header cannot be attached to a simple cross-site form/fetch, and this server answers
 * no CORS preflight, so the browser blocks such a request before it arrives.
 */
function writableRequest(req) {
  return methodOf(req) === 'POST' && textOf(req?.headers?.['x-skills-panel']) === '1'
}

async function readBody(req) {
  return new Promise((resolve) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 1_000_000) {
        resolve(undefined)
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.trim() === '') return resolve({})
      try {
        resolve(JSON.parse(text))
      } catch {
        resolve(undefined)
      }
    })
    req.on('error', () => resolve(undefined))
  })
}

/* ── plugin entry ───────────────────────────────────────────────────── */

export function apply(ctx) {
  const server = ctx.get('webServer')
  if (server === undefined || server === null || typeof server.register !== 'function') {
    log('no web server: the skills panel cannot answer its page')
    return
  }
  let lastScan = { key: '', at: 0, state: undefined }

  const stateFor = (workspace, scope) => {
    const home = homedir()
    const key = `${home}::${workspace}::${scope ?? ''}`
    if (lastScan.state !== undefined && lastScan.key === key && Date.now() - lastScan.at < SCAN_TTL_MS) {
      return lastScan.state
    }
    const state = buildState(home, workspace, scope)
    lastScan = { key, at: Date.now(), state }
    return state
  }

  // One upstream check at a time per (workspace, scope): the sidebar, the settings page and the
  // global page all hit the same GitHub quota, so concurrent clicks share a single run.
  let inflight
  const checkOnce = async (workspace, scope, options) => {
    const key = `${workspace}::${scope ?? ''}`
    if (inflight !== undefined && inflight.key === key) return inflight.promise
    const entry = { key, promise: undefined }
    entry.promise = checkAll(ctx, homedir(), workspace, { ...options, scope })
    inflight = entry
    try {
      return await entry.promise
    } finally {
      if (inflight === entry) inflight = undefined
    }
  }

  const routes = [
    [
      `${BASE}/state`,
      (req, res) => {
        const method = methodOf(req)
        if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' })
        const search = queryOf(req)
        const workspace = textOf(search.get('workspace') ?? '')
        const scope = textOf(search.get('scope') ?? '')
        try {
          sendJson(res, 200, stateFor(workspace, scope))
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'scan', message: `读取技能失败：${String(error?.message ?? error)}` })
        }
      },
    ],
    [
      `${BASE}/check`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: 'method' })
        const search = queryOf(req)
        const workspace = textOf(search.get('workspace') ?? '')
        const translate = search.get('translate') !== '0'
        const scope = textOf(search.get('scope') ?? '')
        try {
          const state = await checkOnce(workspace, scope, { translate })
          lastScan = { key: '', at: 0, state: undefined }
          sendJson(res, 200, state)
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'check', message: `检查失败：${String(error?.message ?? error)}` })
        }
      },
    ],
    // Translate the skills the label table does not cover yet, without touching GitHub.
    [
      `${BASE}/translate`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: 'method' })
        const search = queryOf(req)
        const workspace = textOf(search.get('workspace') ?? '')
        try {
          const scope = textOf(search.get('scope') ?? '')
          const translation = await translateMissing(ctx, homedir(), workspace, scope)
          lastScan = { key: '', at: 0, state: undefined }
          sendJson(res, 200, { ok: true, translation, state: buildState(homedir(), workspace, scope) })
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'translate', message: String(error?.message ?? error) })
        }
      },
    ],
    [
      `${BASE}/update`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: 'method' })
        const search = queryOf(req)
        const workspace = textOf(search.get('workspace') ?? '')
        const body = await readBody(req)
        if (body === undefined) return sendJson(res, 400, { ok: false, error: 'body' })
        const slugs = listOf(record(body)['slugs']).filter((one) => typeof one === 'string')
        try {
          const scope = textOf(search.get('scope') ?? '')
          const outcome = await applyUpdates(homedir(), workspace, slugs, scope)
          lastScan = { key: '', at: 0, state: undefined }
          sendJson(res, 200, outcome)
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'update', message: String(error?.message ?? error) })
        }
      },
    ],
    // The Client half says once, on registration, whether its panel entry is live. Nothing else
    // depends on it: it exists so a user (or the agent that built the plugin) can tell "the page
    // never loaded the client" from "the host refused the slot registration".
    [
      `${BASE}/hello`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: 'method' })
        const body = await readBody(req)
        if (body === undefined) return sendJson(res, 400, { ok: false, error: 'body' })
        const note = record(body)
        writeClientNote(homedir(), {
          at: new Date().toISOString(),
          entry: note['entry'] === true,
          reason: textOf(note['reason']),
          page: textOf(note['page']),
        })
        sendJson(res, 200, { ok: true })
      },
    ],
    // The one maintenance door the page offers: the label table. It is a file on this machine,
    // so the host opens it with a desktop editor.
    [
      `${BASE}/open`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: 'method' })
        const body = await readBody(req)
        if (body === undefined) return sendJson(res, 400, { ok: false, error: 'body' })
        const target = textOf(record(body)['target'])
        try {
          const opened = openTarget(homedir(), target)
          sendJson(res, 200, { ok: true, target, path: opened })
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'open', message: String(error?.message ?? error) })
        }
      },
    ],
    // MCP 只读视图：谁的服务器、连没连上、连上的有几个工具。读不到 mcpManager 时说清楚，
    // 而不是假装列表是空的（那会和"一台都没配置"混成同一件事）。
    [
      `${BASE}/mcp`,
      (req, res) => {
        const method = methodOf(req)
        if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' })
        try {
          sendJson(res, 200, mcpPayload(ctx))
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'mcp', message: String(error?.message ?? error) })
        }
      },
    ],
    // 探针：临时连一次拿工具清单。name 必须合法**且**在当前的 list() 里，不接受任意名字。
    [
      `${BASE}/mcp/probe`,
      async (req, res) => {
        const method = methodOf(req)
        if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' })
        const name = textOf(queryOf(req).get('name') ?? '')
        if (!MCP_NAME.test(name)) return sendJson(res, 400, { ok: false, error: 'name', message: '服务器名不合法' })
        const manager = mcpManagerOf(ctx)
        if (manager === undefined || typeof manager.probe !== 'function') {
          return sendJson(res, 404, { ok: false, error: 'mcp', message: '这个宿主的版本没有 MCP 服务' })
        }
        let known = new Set()
        try {
          known = new Set(mcpServersOf(manager).map((one) => one.name))
        } catch (error) {
          return sendJson(res, 500, { ok: false, error: 'mcp', message: String(error?.message ?? error) })
        }
        if (!known.has(name)) return sendJson(res, 404, { ok: false, error: 'name', message: `没有这台服务器：${name}` })
        try {
          sendJson(res, 200, await probePayload(ctx, manager, name))
        } catch (error) {
          sendJson(res, 500, { ok: false, error: 'probe', message: String(error?.message ?? error) })
        }
      },
    ],
    [
      `${BASE}/client`,
      (req, res) => {
        if (methodOf(req) !== 'GET' && methodOf(req) !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' })
        sendJson(res, 200, { ok: true, client: readClientNote(homedir()) ?? null })
      },
    ],
    // Which credential source the GitHub calls use, and what the quota looks like right now.
    // The token itself is never returned: the source name is enough to tell 60/h from 5000/h.
    [
      `${BASE}/info`,
      async (req, res) => {
        if (methodOf(req) !== 'GET' && methodOf(req) !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method' })
        sendJson(res, 200, { ok: true, ...(await rateInfo()) })
      },
    ],
    // The panel's "GitHub 令牌" field writes ~/.dsh/skills-panel/token; an empty token clears it.
    // The answer is rateInfo(), so the field can show the new source and quota without a second
    // request — and a rejected token shows up as status 401 right away.
    [
      `${BASE}/token`,
      async (req, res) => {
        if (!writableRequest(req)) return sendJson(res, 405, { ok: false, error: '请求没带 x-skills-panel: 1，不接受写入' })
        const body = await readBody(req)
        if (body === undefined) return sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' })
        const raw = textOf(record(body)['token'])
        const cleaned = raw.replace(/\s+/g, '')
        if (cleaned !== '' && !/^[A-Za-z0-9_]{20,255}$/.test(cleaned)) {
          return sendJson(res, 400, { ok: false, error: 'token 看起来不对：只接受字母、数字和下划线，长度 20~255' })
        }
        try {
          saveTokenFile(cleaned)
        } catch (error) {
          return sendJson(res, 500, { ok: false, error: `写不了 token 文件：${String(error?.message ?? error)}` })
        }
        sendJson(res, 200, { ok: true, cleared: cleaned === '', ...(await rateInfo()) })
      },
    ],
  ]

  const disposers = []
  for (const [path, handler] of routes) {
    try {
      const dispose = server.register({ kind: 'exact', path, handler })
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch (error) {
      log(`cannot answer ${path}: ${error?.message ?? error}`)
    }
  }
  ctx.effect(
    () => () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {}
      }
    },
    'dsh-skills-panel: host routes',
  )
  log(`serving ${String(routes.length)} routes under ${BASE}`)
}
