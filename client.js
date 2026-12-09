/**
 * Client half of dsh-skills-panel: one better-sidebar tab that shows the skills
 * card (grouped by the GitHub repo each skill was installed from, with an
 * upstream check and one-click update).
 */
window.__ModuleLoader__.load({
  id: 'dsh-skills-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const PACKAGE = 'dsh-skills-panel'
    const BASE = '/dsh-skills-panel'
    /** 一键去 GitHub 生成令牌：classic 默认勾上 public_repo（只读公开仓库就够了）。 */
    const TOKEN_URL_CLASSIC = 'https://github.com/settings/tokens/new?scopes=public_repo&description=dsh-skills-panel'
    /** fine-grained 那条要手动点权限，所以只开入口、不预填。 */
    const TOKEN_URL_FINE = 'https://github.com/settings/personal-access-tokens/new'
    const GITHUB_PATH =
      'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z'

    const DICT_ZH = {
      description: '按来源仓库列出本机技能，检查新版并一键更新',
      refresh: '检查更新',
      checking: '检查中…',
      meta: '{total} 个',
      metaUpdates: '{updates} 个有新版',
      metaChecked: '检查于 {at}',
      metaUnchecked: '还没检查过',
      groupLocal: '本机',
      openRepo: '打开来源仓库',
      statusFresh: '最新',
      statusStale: '有新版',
      statusUnknown: '未检查',
      statusLocal: '本机',
      update: '更新',
      updateAll: '全部更新',
      confirmAll: '确认更新 {count} 个',
      updating: '更新中…',
      cancel: '取消',
      empty: '这台机器上还没发现技能',
      emptyHint: '把技能放进 ~/.agents/skills 或 ~/.dsh/skills 再点检查。',
      failed: '读取技能列表失败：{error}',
      retry: '重试',
      panelTitle: '技能库',
      openLabels: '打开标签文件',
      tokenOpen: 'GitHub 令牌',
      tokenTitle: 'GitHub 令牌',
      tokenHintShort: '存到 ~/.dsh/skills-panel/token（只取第一行），立即生效；留空保存=清除。',
      tokenPlaceholder: 'ghp_… 或 github_pat_…',
      tokenSave: '保存',
      tokenSaving: '保存中…',
      tokenClear: '清除',
      tokenClose: '收起',
      tokenLoading: '正在读取当前令牌…',
      tokenNone: '当前：免登录，每小时 60 次',
      tokenEnv: '当前：环境变量 {name}，每小时 5000 次',
      tokenFile: '当前：本机 token 文件，每小时 5000 次',
      tokenRemaining: ' · 剩余 {remaining}/{limit}',
      tokenRejected: ' · 被 GitHub 拒绝（{status}），换一个再试',
      tokenSaved: '已保存，下一次检查就用新令牌。',
      tokenCleared: '已清除本机 token 文件。',
      tokenGetHint: '还没有令牌？',
      tokenGetLink: '在 GitHub 生成一个',
      tokenGetFine: 'fine-grained 版',
      tokenGetTitle: '打开 GitHub 生成 classic token，public_repo 已预勾（只读公开仓库就够）',
      tokenGetFineTitle: '打开 GitHub 生成 fine-grained token：Public repositories → Contents: Read',
      tokenHostStale: '这个字段要新宿主：当前宿主还是旧版（{version}），把 DSH 完全退出再启动一次就能保存。',
    }

    const DICT_EN = {
      description: 'Lists local skills by source repo, checks upstream and updates them',
      refresh: 'Check for updates',
      checking: 'Checking…',
      meta: '{total} skills',
      metaUpdates: '{updates} with updates',
      metaChecked: 'checked at {at}',
      metaUnchecked: 'not checked yet',
      groupLocal: 'Local',
      openRepo: 'Open source repository',
      statusFresh: 'latest',
      statusStale: 'update',
      statusUnknown: 'unchecked',
      statusLocal: 'local',
      update: 'Update',
      updateAll: 'Update all',
      confirmAll: 'Update {count}',
      updating: 'Updating…',
      cancel: 'Cancel',
      empty: 'No skill found on this machine',
      emptyHint: 'Put skills under ~/.agents/skills or ~/.dsh/skills, then check again.',
      failed: 'Cannot read the skill list: {error}',
      retry: 'Retry',
      panelTitle: 'Skills',
      openLabels: 'Open label file',
      tokenOpen: 'GitHub token',
      tokenTitle: 'GitHub token',
      tokenHintShort: 'Stored in ~/.dsh/skills-panel/token (first line); effective immediately; an empty save clears it.',
      tokenPlaceholder: 'ghp_… or github_pat_…',
      tokenSave: 'Save',
      tokenSaving: 'Saving…',
      tokenClear: 'Clear',
      tokenClose: 'Close',
      tokenLoading: 'Reading the current token…',
      tokenNone: 'Current: anonymous, 60 requests/hour',
      tokenEnv: 'Current: environment {name}, 5000 requests/hour',
      tokenFile: 'Current: local token file, 5000 requests/hour',
      tokenRemaining: ' · {remaining}/{limit} left',
      tokenRejected: ' · rejected by GitHub ({status})',
      tokenSaved: 'Saved. The next check uses the new token.',
      tokenCleared: 'Cleared the local token file.',
      tokenGetHint: 'No token yet?',
      tokenGetLink: 'Create one on GitHub',
      tokenGetFine: 'fine-grained',
      tokenGetTitle: 'Open GitHub to create a classic token with public_repo pre-selected (read-only is enough)',
      tokenGetFineTitle: 'Open GitHub to create a fine-grained token: Public repositories → Contents: Read',
      tokenHostStale: 'This field needs the new host: the running one is {version}. Quit DSH completely and start it again.',
    }

    const interpolateOf = (dict, key, vars) => {
      const raw = typeof dict[key] === 'string' ? dict[key] : key
      if (vars === undefined || vars === null) return raw
      return raw.replace(/\{(\w+)\}/g, (_, name) => (vars[name] === undefined ? '' : String(vars[name])))
    }

    const dictionaryOf = () => {
      const language =
        typeof navigator === 'object' && navigator !== null && typeof navigator.language === 'string'
          ? navigator.language.toLowerCase()
          : 'zh'
      return language.startsWith('zh') ? DICT_ZH : DICT_EN
    }

    function createTranslate(ctx) {
      const fallback = (key, vars) => interpolateOf(dictionaryOf(), key, vars)
      const locale = ctx === undefined || ctx === null ? undefined : ctx.get('locale') ?? ctx.locale
      if (locale === undefined || locale === null || typeof locale.bind !== 'function') {
        return { t: fallback, dispose: () => {} }
      }
      let dispose = () => {}
      try {
        if (typeof locale.register === 'function') {
          const registered = locale.register(PACKAGE, { zh: DICT_ZH, en: DICT_EN })
          if (typeof registered === 'function') dispose = registered
        }
      } catch (error) {
        console.warn(`[${PACKAGE}] locale dictionary refused: ${error?.message ?? error}`)
      }
      let bound
      try {
        bound = locale.bind(PACKAGE)
      } catch {
        bound = undefined
      }
      const t = (key, vars) => {
        if (typeof bound === 'function') {
          try {
            const value = vars === undefined ? bound(key) : bound(key, vars)
            if (typeof value === 'string' && value !== '' && value !== key) return value
          } catch {}
        }
        return fallback(key, vars)
      }
      return { t, dispose }
    }

    const CSS = `.dsp-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;overflow:hidden}
.dsp-toolbar{display:flex;align-items:center;gap:8px;padding:10px 12px 8px;flex:0 0 auto}
.dsp-meta{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsp-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:0 0 auto;padding:0}
.dsp-icon-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsp-icon-btn:disabled{cursor:default;opacity:.5}
.dsp-icon-btn.dsp-spin svg{animation:dsp-rotate 1s linear infinite}
@keyframes dsp-rotate{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.dsp-list{flex:1 1 auto;min-height:0;overflow:auto;padding:0 8px 12px}
.dsp-group{display:flex;align-items:center;gap:2px;border-radius:6px}
.dsp-group:hover{background:var(--dsw-alias-bg-layer-1)}
.dsp-group-title{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-weight:600;text-align:left;padding:7px 6px;border-radius:6px;cursor:pointer}
.dsp-caret{width:10px;flex:0 0 10px;color:var(--dsw-alias-label-secondary);font-size:10px}
.dsp-group-label{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsp-group-count{flex:0 0 auto;color:var(--dsw-alias-label-secondary);font-weight:400}
.dsp-repo{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin-right:4px;border-radius:6px;color:var(--dsw-alias-label-secondary);flex:0 0 auto}
.dsp-repo:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsp-rows{display:flex;flex-direction:column;padding:2px 0 4px 22px}
.dsp-row{display:flex;flex-direction:column;gap:1px;padding:4px 6px;border-radius:6px;min-width:0}
.dsp-row:hover{background:var(--dsw-alias-bg-layer-1)}
.dsp-row-main{display:flex;align-items:center;gap:8px;min-width:0}
.dsp-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-link,var(--dsw-alias-state-business-primary,#4d93f8))}
.dsp-zh-name{flex:0 1 auto;min-width:0;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:var(--dsw-alias-label-primary)}
.dsp-desc{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-secondary);opacity:.9;padding-left:12px}
.dsp-state{flex:0 0 auto;font-size:12px;color:var(--dsw-alias-label-secondary);margin-left:auto}
.dsp-state-stale{color:var(--dsw-alias-state-warn-primary)}
.dsp-state-fresh{color:var(--dsw-alias-state-success-primary)}
.dsp-state-local{color:var(--dsw-alias-label-secondary)}
.dsp-update-btn{flex:0 0 auto;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:1px 7px;border-radius:5px;cursor:pointer}
.dsp-update-btn:hover{background:var(--dsw-alias-bg-layer-2)}
.dsp-update-btn:disabled{opacity:.5;cursor:default}
.dsp-bar{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:12px}
.dsp-bar-text{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsp-primary{flex:0 0 auto;border:1px solid var(--dsw-alias-link,var(--dsw-alias-brand-primary));border-radius:6px;background:transparent;color:var(--dsw-alias-link,var(--dsw-alias-label-primary));font:inherit;font-size:12px;padding:3px 10px;cursor:pointer}
.dsp-primary:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}
.dsp-primary:disabled{opacity:.55;cursor:default}
.dsp-ghost{flex:0 0 auto;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;cursor:pointer}
.dsp-ghost:hover{background:var(--dsw-alias-bg-layer-2)}
.dsp-note{padding:8px 12px 0;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsp-note-error{color:var(--dsw-alias-state-error-primary)}
.dsp-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;flex:1 1 auto;padding:24px 16px;color:var(--dsw-alias-label-secondary);text-align:center;font-size:12px}
.dsp-foot{flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsp-link{border:0;background:transparent;padding:0;color:var(--dsw-alias-link,var(--dsw-alias-state-business-primary,#4d93f8));font:inherit;font-size:12px;cursor:pointer}
.dsp-link:hover{text-decoration:underline}
.dsp-link[aria-expanded="true"]{color:var(--dsw-alias-label-secondary)}
.dsp-token{flex:0 0 auto;display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsp-token-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:600}
.dsp-token-state{font-weight:400;color:var(--dsw-alias-label-secondary)}
.dsp-token-input{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.dsp-token-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsp-token-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dsp-token-more{font-size:11px;color:var(--dsw-alias-label-tertiary)}
.dsp-token-link{color:var(--dsw-alias-link,var(--dsw-alias-label-secondary));text-decoration:none}
.dsp-token-link:hover{text-decoration:underline}
.dsp-token-msg{font-size:11px;color:var(--dsw-alias-state-success-primary)}
.dsp-token-msg-warn{color:var(--dsw-alias-state-warn-primary)}
`

    /* ── host calls ─────────────────────────────────────────────────── */

    const workspaceOf = (scope) => {
      const cwd = scope === undefined || scope === null ? '' : scope.cwd
      return typeof cwd === 'string' ? cwd : ''
    }

    // A request carries the workspace path, and optionally a scan scope ('all' = every
    // registered workspace; the tab never asks for it, the host keeps it for scripts).
    const withWorkspace = (path, workspace, scope) => {
      const params = []
      if (workspace !== '') params.push(`workspace=${encodeURIComponent(workspace)}`)
      if (typeof scope === 'string' && scope !== '') params.push(`scope=${encodeURIComponent(scope)}`)
      return params.length === 0 ? path : `${path}?${params.join('&')}`
    }

    async function readJson(response) {
      const text = await response.text()
      let value
      try {
        value = JSON.parse(text)
      } catch {
        value = undefined
      }
      if (!response.ok) {
        const error = value !== undefined && typeof value === 'object' ? value : {}
        // Prefer the host's sentence over its short code: a bare "check" is unreadable.
        throw new Error(String(error.message ?? error.error ?? response.status))
      }
      if (value === undefined || typeof value !== 'object' || value === null) throw new Error('empty')
      return value
    }

    async function getState(workspace, scope) {
      return readJson(
        await fetch(withWorkspace(`${BASE}/state`, workspace, scope), { cache: 'no-store', credentials: 'same-origin' }),
      )
    }

    async function post(path, workspace, body, scope) {
      return readJson(
        await fetch(withWorkspace(`${BASE}${path}`, workspace, scope), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'x-skills-panel': '1' },
          body: JSON.stringify(body ?? {}),
        }),
      )
    }

    function reportClient(tabLive, stage) {
      try {
        void fetch(`${BASE}/hello`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'x-skills-panel': '1' },
          body: JSON.stringify({
            tab: tabLive,
            reason: stage ?? '',
            page: typeof location === 'object' && location !== null ? String(location.origin) : '',
          }),
        }).catch(() => {})
      } catch {}
    }

    /* ── bits ───────────────────────────────────────────────────────── */

    function GithubMark(size) {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: GITHUB_PATH }),
      )
    }

    function RefreshMark(size) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.8-4.06' }),
        h('path', { d: 'M13.7 1.6v3.1h-3.1' }),
      )
    }

    function SkillsMark(size) {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M8 1.6l1.5 3.6L13 6.7l-3.5 1.5L8 11.8 6.5 8.2 3 6.7l3.5-1.5L8 1.6z' }),
        h('path', { d: 'M12.9 10.6l.7 1.6 1.7.7-1.7.7-.7 1.6-.7-1.6-1.7-.7 1.7-.7.7-1.6z' }),
      )
    }

    function clockOf(iso) {
      if (typeof iso !== 'string' || iso === '') return ''
      const at = new Date(iso)
      if (Number.isNaN(at.getTime())) return ''
      return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
    }

    const statusKeyOf = (status) => {
      if (status === 'fresh') return 'statusFresh'
      if (status === 'stale') return 'statusStale'
      if (status === 'local') return 'statusLocal'
      return 'statusUnknown'
    }

    /* ── panel ──────────────────────────────────────────────────────── */

    function Panel(props) {
      const t = props.t
      const visible = props.visible !== false
      const workspace = workspaceOf(props.scope)
      const [data, setData] = useState(null)
      const [phase, setPhase] = useState('idle')
      const [error, setError] = useState('')
      const [checking, setChecking] = useState(false)
      const [updating, setUpdating] = useState(false)
      const [confirming, setConfirming] = useState(false)
      const [note, setNote] = useState('')
      const [expanded, setExpanded] = useState([])
      const [tokenOpen, setTokenOpen] = useState(false)
      const [tokenInfo, setTokenInfo] = useState(null)
      const [tokenDraft, setTokenDraft] = useState('')
      const [tokenBusy, setTokenBusy] = useState(false)
      const [tokenMsg, setTokenMsg] = useState('')
      const [tokenMsgWarn, setTokenMsgWarn] = useState(false)
      const autoChecked = useRef(false)
      const alive = useRef(true)

      useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      const load = useCallback(async () => {
        setPhase('loading')
        setError('')
        try {
          const state = await getState(workspace)
          if (!alive.current) return
          setData(state)
          setPhase('ready')
        } catch (failure) {
          if (!alive.current) return
          setError(String(failure?.message ?? failure))
          setPhase('error')
        }
      }, [workspace])

      const check = useCallback(async () => {
        setChecking(true)
        setError('')
        setNote('')
        try {
          const state = await post('/check', workspace, {})
          if (!alive.current) return
          setData(state)
          setPhase('ready')
          if (typeof state.note === 'string' && state.note !== '') setNote(state.note)
        } catch (failure) {
          if (!alive.current) return
          setError(`${t('checking')} ${String(failure?.message ?? failure)}`)
        } finally {
          if (alive.current) setChecking(false)
        }
      }, [t, workspace])

      const update = useCallback(
        async (slugs) => {
          setUpdating(true)
          setConfirming(false)
          setError('')
          setNote('')
          try {
            const outcome = await post('/update', workspace, { slugs: slugs ?? [] })
            if (!alive.current) return
            if (outcome.state !== undefined) setData(outcome.state)
            setNote(typeof outcome.text === 'string' ? outcome.text : '')
            setPhase('ready')
          } catch (failure) {
            if (!alive.current) return
            setError(String(failure?.message ?? failure))
          } finally {
            if (alive.current) setUpdating(false)
          }
        },
        [workspace],
      )

      // Two maintenance doors that used to sit on the wide page, which is gone: the label table in
      // a text editor, and the GitHub token the check spends. The token is only read when the
      // field is opened — opening the tab must never spend a GitHub request on its own.
      const openLabels = useCallback(async () => {
        setError('')
        try {
          await post('/open', workspace, { target: 'labels' })
        } catch (failure) {
          if (alive.current) setError(String(failure?.message ?? failure))
        }
      }, [workspace])

      const loadToken = useCallback(async () => {
        try {
          const answer = await readJson(
            await fetch(`${BASE}/info`, { cache: 'no-store', credentials: 'same-origin' }),
          )
          if (!alive.current) return
          setTokenInfo(answer)
          // An older host answers /info without the feature list: the write route is not there yet,
          // so say so before someone pastes a token that cannot be saved.
          if (!(Array.isArray(answer.features) ? answer.features : []).includes('token')) {
            setTokenMsg(t('tokenHostStale', { version: answer.version || '—' }))
            setTokenMsgWarn(true)
          }
        } catch (failure) {
          if (!alive.current) return
          setTokenInfo({ tokenSource: 'none', envToken: '', hasTokenFile: false, rate: { limit: 0, remaining: 0, status: 0 } })
          setTokenMsg(String(failure?.message ?? failure))
          setTokenMsgWarn(true)
        }
      }, [t])

      const toggleToken = useCallback(() => {
        if (tokenOpen) {
          setTokenOpen(false)
          return
        }
        setTokenOpen(true)
        setTokenMsg('')
        setTokenMsgWarn(false)
        void loadToken()
      }, [loadToken, tokenOpen])

      const writeToken = useCallback(
        async (value) => {
          setTokenBusy(true)
          setTokenMsg('')
          setTokenMsgWarn(false)
          try {
            const answer = await post('/token', '', { token: value })
            if (!alive.current) return
            setTokenInfo(answer)
            setTokenDraft('')
            setTokenMsg(value === '' ? t('tokenCleared') : t('tokenSaved'))
            const status = typeof answer.rate?.status === 'number' ? answer.rate.status : 0
            setTokenMsgWarn(status >= 400)
          } catch (failure) {
            if (!alive.current) return
            const raw = String(failure?.message ?? failure)
            const stale = raw === '404' || raw === '405' || raw === 'empty'
            setTokenMsg(stale ? t('tokenHostStale', { version: tokenInfo?.version || '—' }) : raw)
            setTokenMsgWarn(true)
          } finally {
            if (alive.current) setTokenBusy(false)
          }
        },
        [t, tokenInfo],
      )

      useEffect(() => {
        void load()
      }, [load])

      const checkedAt = data === null ? '' : clockOf(data.checkedAt)
      useEffect(() => {
        if (!visible || autoChecked.current) return
        autoChecked.current = true
        if (data !== null && checkedAt === '' && typeof data.total === 'number' && data.total > 0) void check()
      }, [check, checkedAt, data, visible])

      const groups = data !== null && Array.isArray(data.groups) ? data.groups : []
      const total = data !== null && typeof data.total === 'number' ? data.total : 0
      const updates = data !== null && typeof data.updates === 'number' ? data.updates : 0

      const meta = useMemo(() => {
        const parts = [t('meta', { total: String(total) }), t('metaUpdates', { updates: String(updates) })]
        parts.push(checkedAt === '' ? t('metaUnchecked') : t('metaChecked', { at: checkedAt }))
        return parts.join(' · ')
      }, [checkedAt, t, total, updates])

      const toggle = (key) => {
        setExpanded((current) => (current.includes(key) ? current.filter((one) => one !== key) : [...current, key]))
      }

      const head = h(
        'div',
        { className: 'dsp-toolbar' },
        h('span', { className: 'dsp-meta', title: meta }, meta),
        h(
          'button',
          {
            type: 'button',
            className: `dsp-icon-btn${checking ? ' dsp-spin' : ''}`,
            title: checking ? t('checking') : t('refresh'),
            'aria-label': t('refresh'),
            disabled: checking || updating,
            onClick: () => {
              void check()
            },
          },
          RefreshMark(14),
        ),
      )

      const body = []
      if (phase === 'loading' && data === null) body.push(h('div', { className: 'dsp-empty', key: 'loading' }, t('checking')))
      if (phase === 'error' && data === null) {
        body.push(
          h(
            'div',
            { className: 'dsp-empty', key: 'error' },
            h('span', null, t('failed', { error })),
            h(
              'button',
              { type: 'button', className: 'dsp-ghost', onClick: () => void load() },
              t('retry'),
            ),
          ),
        )
      }
      if (data !== null && total === 0) {
        body.push(
          h(
            'div',
            { className: 'dsp-empty', key: 'empty' },
            h('span', null, t('empty')),
            h('span', null, t('emptyHint')),
          ),
        )
      }
      for (const group of groups) {
        const key = typeof group.key === 'string' ? group.key : ''
        const isOpen = expanded.includes(key)
        const label = group.repoUrl === '' ? t('groupLocal') : group.label
        const items = Array.isArray(group.items) ? group.items : []
        const groupNode = h(
          'div',
          { className: 'dsp-group', key: `group:${key}` },
          h(
            'button',
            {
              type: 'button',
              className: 'dsp-group-title',
              'aria-expanded': isOpen ? 'true' : 'false',
              title: label,
              onClick: () => {
                toggle(key)
              },
            },
            h('span', { className: 'dsp-caret' }, isOpen ? '\u25BE' : '\u25B8'),
            h('span', { className: 'dsp-group-label' }, label),
            h('span', { className: 'dsp-group-count' }, `· ${String(typeof group.count === 'number' ? group.count : items.length)}`),
          ),
          group.repoUrl === '' || typeof group.repoUrl !== 'string'
            ? null
            : h(
                'a',
                {
                  className: 'dsp-repo',
                  href: group.repoUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                  title: t('openRepo'),
                  'aria-label': t('openRepo'),
                },
                GithubMark(14),
              ),
        )
        body.push(groupNode)
        if (isOpen) {
          body.push(
            h(
              'div',
              { className: 'dsp-rows', key: `rows:${key}` },
              ...items.map((item) => {
                const slug = typeof item.slug === 'string' ? item.slug : ''
                const status = typeof item.status === 'string' ? item.status : 'unknown'
                const stateClass = status === 'stale' ? ' dsp-state-stale' : status === 'fresh' ? ' dsp-state-fresh' : ''
                // The Chinese label is a display-only side-car: the skill file itself is untouched.
                const zh = typeof item.zh === 'object' && item.zh !== null ? item.zh : undefined
                const zhText =
                  zh === undefined
                    ? ''
                    : [zh.name, zh.description]
                        .filter((one) => typeof one === 'string' && one !== '')
                        .join(' — ')
                const tooltip =
                  zhText !== '' ? zhText : typeof item.summary === 'string' && item.summary !== '' ? item.summary : slug
                const zhName = zh !== undefined && typeof zh.name === 'string' ? zh.name : ''
                const zhDescription = zh !== undefined && typeof zh.description === 'string' ? zh.description : ''
                const lineText =
                  zhDescription !== ''
                    ? zhDescription
                    : typeof item.summary === 'string' && item.summary !== ''
                      ? item.summary
                      : ''
                return h(
                  'div',
                  { className: 'dsp-row', key: `${key}:${slug}` },
                  h(
                    'div',
                    { className: 'dsp-row-main' },
                    h('span', { className: 'dsp-name', title: tooltip, 'aria-label': tooltip }, slug),
                    zhName === '' ? null : h('span', { className: 'dsp-zh-name', title: zhName }, zhName),
                    h('span', { className: `dsp-state${stateClass}` }, t(statusKeyOf(status))),
                    status === 'stale'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsp-update-btn',
                            disabled: updating,
                            onClick: () => {
                              void update([slug])
                            },
                          },
                          updating ? t('updating') : t('update'),
                        )
                      : null,
                  ),
                  lineText === '' ? null : h('div', { className: 'dsp-desc', title: lineText }, lineText),
                )
              }),
            ),
          )
        }
      }

      const tokenStateText = () => {
        const info = tokenInfo
        if (info === null) return t('tokenLoading')
        const rate = info.rate ?? {}
        const status = typeof rate.status === 'number' ? rate.status : 0
        const source =
          info.tokenSource === 'file'
            ? t('tokenFile')
            : info.tokenSource === 'env'
              ? t('tokenEnv', { name: info.envToken || 'GITHUB_TOKEN' })
              : t('tokenNone')
        const tail =
          status >= 400
            ? t('tokenRejected', { status: String(status) })
            : t('tokenRemaining', { remaining: String(rate.remaining ?? 0), limit: String(rate.limit ?? 0) })
        return source + tail
      }

      const tokenHostStale =
        tokenInfo !== null && !(Array.isArray(tokenInfo.features) ? tokenInfo.features : []).includes('token')

      const tokenBlock = tokenOpen
        ? h(
            'div',
            { className: 'dsp-token', key: 'token' },
            h(
              'div',
              { className: 'dsp-token-head' },
              h('span', null, t('tokenTitle')),
              h('span', { className: 'dsp-token-state' }, tokenStateText()),
            ),
            h('input', {
              className: 'dsp-token-input',
              type: 'password',
              value: tokenDraft,
              placeholder: t('tokenPlaceholder'),
              'aria-label': t('tokenTitle'),
              autoComplete: 'off',
              spellCheck: false,
              onChange: (event) => {
                setTokenDraft(event.target.value)
              },
              onKeyDown: (event) => {
                if (event.key !== 'Enter' || tokenBusy) return
                event.preventDefault()
                void writeToken(tokenDraft.trim())
              },
            }),
            h(
              'div',
              { className: 'dsp-token-row' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsp-primary',
                  disabled: tokenBusy || tokenHostStale,
                  onClick: () => {
                    void writeToken(tokenDraft.trim())
                  },
                },
                tokenBusy ? t('tokenSaving') : t('tokenSave'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsp-ghost',
                  disabled: tokenBusy || tokenHostStale || tokenInfo === null || tokenInfo.tokenSource !== 'file',
                  onClick: () => {
                    void writeToken('')
                  },
                },
                t('tokenClear'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsp-ghost',
                  onClick: () => {
                    setTokenOpen(false)
                  },
                },
                t('tokenClose'),
              ),
            ),
            h(
              'div',
              { className: 'dsp-token-more' },
              h('span', null, `${t('tokenGetHint')} `),
              h(
                'a',
                { className: 'dsp-token-link', href: TOKEN_URL_CLASSIC, target: '_blank', rel: 'noreferrer', title: t('tokenGetTitle') },
                t('tokenGetLink'),
              ),
              h('span', null, ' · '),
              h(
                'a',
                { className: 'dsp-token-link', href: TOKEN_URL_FINE, target: '_blank', rel: 'noreferrer', title: t('tokenGetFineTitle') },
                t('tokenGetFine'),
              ),
            ),
            h('div', { className: 'dsp-token-hint' }, t('tokenHintShort')),
            tokenMsg === '' ? null : h('div', { className: `dsp-token-msg${tokenMsgWarn ? ' dsp-token-msg-warn' : ''}` }, tokenMsg),
          )
        : null

      return h(
        'div',
        { className: 'dsp-root' },
        h('style', null, CSS),
        head,
        note === '' ? null : h('div', { className: 'dsp-note' }, note),
        error === '' || data === null ? null : h('div', { className: 'dsp-note dsp-note-error' }, error),
        h('div', { className: 'dsp-list' }, ...body),
        updates > 0 || updating
          ? h(
              'div',
              { className: 'dsp-bar' },
              h(
                'span',
                { className: 'dsp-bar-text' },
                updating ? t('updating') : t('metaUpdates', { updates: String(updates) }),
              ),
              confirming
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsp-primary',
                      disabled: updating,
                      onClick: () => {
                        void update([])
                      },
                    },
                    t('confirmAll', { count: String(updates) }),
                  )
                : h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsp-primary',
                      disabled: updating,
                      onClick: () => {
                        setConfirming(true)
                      },
                    },
                    t('updateAll'),
                  ),
              confirming
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsp-ghost',
                      disabled: updating,
                      onClick: () => {
                        setConfirming(false)
                      },
                    },
                    t('cancel'),
                  )
                : null,
            )
          : null,
        tokenBlock,
        h(
          'div',
          { className: 'dsp-foot', key: 'foot' },
          h('button', { type: 'button', className: 'dsp-link', onClick: () => void openLabels() }, t('openLabels')),
          h(
            'button',
            {
              type: 'button',
              className: 'dsp-link',
              'aria-expanded': tokenOpen ? 'true' : 'false',
              onClick: () => {
                toggleToken()
              },
            },
            t('tokenOpen'),
          ),
        ),
      )
    }

    // The script ran. If the host only ever sees this stage, the plugin activated no further —
    // most likely dsh-better-sidebar never provided its service.
    reportClient(false, 'factory')

    return {
      inject: ['betterSidebar'],
      apply(ctx) {
        const { t, dispose } = createTranslate(ctx)
        ctx.effect(() => dispose, `${PACKAGE}: locale`)

        // One entry only: the right-sidebar tab. The settings page and the left panel page were
        // dropped on request — they showed the same list in a wider table, and the tab already
        // covers day-to-day use.
        const sidebar = ctx.get('betterSidebar') ?? ctx.betterSidebar
        if (sidebar === undefined || sidebar === null || typeof sidebar.registerTab !== 'function') {
          console.warn(`[${PACKAGE}] better-sidebar is not running: the skills tab cannot be registered`)
          reportClient(false, 'no-service')
          return
        }
        const disposeTab = sidebar.registerTab({
          id: PACKAGE,
          title: () => t('panelTitle'),
          description: () => t('description'),
          icon: (size) => SkillsMark(size),
          order: 45,
          single: true,
          component: (tabProps) => h(Panel, { ...tabProps, t }),
        })
        ctx.effect(() => disposeTab, `${PACKAGE}: sidebar tab`)
        reportClient(true, 'registered')
      },
    }
  },
})
