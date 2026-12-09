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
    /** 设置左栏：排在「专家」(20) 之后、「桌面控制」(62) 之前。 */
    const HUB_SETTINGS_ORDER = 25
    /** 左侧栏页面列表：与插件市场、上下文洞察同一层。 */
    const HUB_PANEL_ORDER = 45

    const GITHUB_PATH =
      'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z'

    const DICT_ZH = {
      title: '技能',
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
      done: '{text}',
      hubTitle: '技能库',
      hubSubtitle: '按来源仓库列出本机技能，检查上游新版，可一键更新',
      hubSearch: '搜索技能',
      hubAllRepos: '全部来源',
      hubAllStatus: '全部状态',
      hubColSkill: '技能',
      hubColName: '中文名',
      hubColRepo: '来源仓库',
      hubColStatus: '状态',
      hubColWhere: '位置',
      hubColUpdated: '更新时间',
      hubWhereUser: '用户级',
      hubOpenLabels: '打开标签文件',
      hubCount: '共 {total} 个',
      hubFiltered: '{shown} / {total}',
      hubNoMatch: '没有匹配的技能',
      hubNoUpdated: '—',
      tokenOpen: 'GitHub 令牌',
      tokenTitle: 'GitHub 令牌',
      tokenHint: '写到 ~/.dsh/skills-panel/token（只取第一行），保存后立即生效、不用重启。文件优先于环境变量；留空保存等于清除。',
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
      tokenEnvAlso: '环境变量 {name} 里也有一个，但文件优先。',
      tokenGetHint: '还没有令牌？',
      tokenGetLink: '在 GitHub 生成一个',
      tokenGetFine: 'fine-grained 版',
      tokenGetTitle: '打开 GitHub 生成 classic token，public_repo 已预勾（只读公开仓库就够）',
      tokenGetFineTitle: '打开 GitHub 生成 fine-grained token：Public repositories → Contents: Read',
      tokenHostStale: '这个字段要新宿主：当前宿主还是旧版（{version}），把 DSH 完全退出再启动一次就能保存。',
    }

    const DICT_EN = {
      title: 'Skills',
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
      done: '{text}',
      hubTitle: 'Skills',
      hubSubtitle: 'Every local skill by source repo, with an upstream check and one-click update',
      hubSearch: 'Search skills',
      hubAllRepos: 'All sources',
      hubAllStatus: 'All states',
      hubColSkill: 'Skill',
      hubColName: '中文名',
      hubColRepo: 'Source repo',
      hubColStatus: 'State',
      hubColWhere: 'Location',
      hubColUpdated: 'Updated',
      hubWhereUser: 'user',
      hubOpenLabels: 'Open label file',
      hubCount: '{total} skills',
      hubFiltered: '{shown} / {total}',
      hubNoMatch: 'No matching skill',
      hubNoUpdated: '—',
      tokenOpen: 'GitHub token',
      tokenTitle: 'GitHub token',
      tokenHint: 'Saved to ~/.dsh/skills-panel/token (first line only); effective immediately, no restart. The file wins over the environment; saving an empty field clears it.',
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
      tokenEnvAlso: 'A token is also set in {name}; the file wins.',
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
/* 技能库：设置页与左侧栏全局页共用的宽视图 */
.dsh-root{box-sizing:border-box;display:flex;flex-direction:column;gap:12px;height:100%;min-height:0;padding:20px 24px 32px;overflow:hidden;color:var(--dsw-alias-label-primary)}
.dsh-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}
.dsh-titles{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}
.dsh-title{margin:0;font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.2px}
.dsh-sub{margin:0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dsh-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-input,.dsh-select{box-sizing:border-box;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.dsh-input{flex:1 1 220px;min-width:160px}
.dsh-meta{margin-left:auto;font-size:12px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
/* The list is the scroller, not the page: the head, the filters and the footer stay put
   while rows scroll under the sticky header. */
.dsh-card{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.dsh-table{width:100%;border-collapse:collapse;font-size:13px}
.dsh-th{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2));text-align:left;font-weight:500;font-size:12px;color:var(--dsw-alias-label-secondary);padding:9px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);white-space:nowrap}
.dsh-td{padding:9px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:top}
.dsh-tr:last-child .dsh-td{border-bottom:0}
.dsh-tr:hover .dsh-td{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-3))}
.dsh-skill{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-slug{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:var(--dsw-alias-label-primary)}
.dsh-desc{font-size:12px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.dsh-zh{font-size:13px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px}
.dsh-repo{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);text-decoration:none;font-size:12px}
.dsh-repo:hover{color:var(--dsw-alias-label-primary)}
.dsh-state{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-state-stale{color:var(--dsw-alias-state-warn-primary)}
.dsh-state-fresh{color:var(--dsw-alias-state-success-primary)}
.dsh-btn{height:30px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
.dsh-btn:hover{background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2))}
.dsh-btn:disabled{opacity:.55;cursor:default}
.dsh-btn-primary{border-color:var(--dsw-alias-link,var(--dsw-alias-brand-primary));color:var(--dsw-alias-link,var(--dsw-alias-brand-primary))}
.dsh-empty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:36px 16px;color:var(--dsw-alias-label-secondary);font-size:13px;text-align:center}
.dsh-note{padding:10px 12px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsh-note-error{color:var(--dsw-alias-state-error-primary)}
.dsh-token{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.dsh-token-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:600}
.dsh-token-state{font-weight:400;font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsh-token-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-token-row .dsh-input{flex:1 1 260px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.dsh-token-hint{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.dsh-token-more{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.dsh-token-more a{color:var(--dsw-alias-link,var(--dsw-alias-brand-primary));text-decoration:none}
.dsh-token-more a:hover{text-decoration:underline}
.dsh-token-msg{font-size:12px;color:var(--dsw-alias-state-success-primary)}
.dsh-token-msg-warn{color:var(--dsw-alias-state-warn-primary)}
.dsh-foot{flex:none;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.dsh-link{color:var(--dsw-alias-link,var(--dsw-alias-label-secondary));text-decoration:none}
.dsh-link:hover{text-decoration:underline}
`

    /* ── host calls ─────────────────────────────────────────────────── */

    const workspaceOf = (scope) => {
      const cwd = scope === undefined || scope === null ? '' : scope.cwd
      return typeof cwd === 'string' ? cwd : ''
    }

    // A request carries the workspace path, and optionally a scan scope ('all' = every
    // registered workspace, which is what the settings page and the global page ask for).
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
      )
    }

    /* ── 技能库：设置页与左侧栏全局页共用的宽视图 ─────────────────────── */

    function flattenOf(data) {
      const groups = data !== null && Array.isArray(data.groups) ? data.groups : []
      const rows = []
      for (const group of groups) {
        const items = Array.isArray(group.items) ? group.items : []
        for (const item of items) {
          rows.push({
            slug: typeof item.slug === 'string' ? item.slug : '',
            summary: typeof item.summary === 'string' ? item.summary : '',
            status: typeof item.status === 'string' ? item.status : 'unknown',
            zh: typeof item.zh === 'object' && item.zh !== null ? item.zh : undefined,
            location: typeof item.location === 'string' ? item.location : '',
            locationKind: typeof item.locationKind === 'string' ? item.locationKind : 'user',
            updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
            repoLabel: typeof group.repoUrl === 'string' && group.repoUrl !== '' ? group.label : '',
            repoUrl: typeof group.repoUrl === 'string' ? group.repoUrl : '',
            groupKey: typeof group.key === 'string' ? group.key : '',
          })
        }
      }
      return rows
    }

    function HubPage(props) {
      const t = props.t
      const workspace = workspaceOf(props.scope)
      const [data, setData] = useState(null)
      const [phase, setPhase] = useState('loading')
      const [error, setError] = useState('')
      const [checking, setChecking] = useState(false)
      const [updating, setUpdating] = useState(false)
      const [confirming, setConfirming] = useState(false)
      const [note, setNote] = useState('')
      const [tokenOpen, setTokenOpen] = useState(false)
      const [tokenInfo, setTokenInfo] = useState(null)
      const [tokenDraft, setTokenDraft] = useState('')
      const [tokenBusy, setTokenBusy] = useState(false)
      const [tokenMsg, setTokenMsg] = useState('')
      const [tokenMsgWarn, setTokenMsgWarn] = useState(false)
      const [query, setQuery] = useState('')
      const [repo, setRepo] = useState('')
      const [state, setState] = useState('')
      const [room, setRoom] = useState(0)
      const alive = useRef(true)
      const rootRef = useRef(null)

      useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      // How much of the page is actually on screen. The host mounts this view in two very
      // different boxes: the settings panel hands down a definite height (`height:100%` means
      // something there), while the left panel page drops the view into an auto-height wrapper
      // where `height:100%` silently means "as tall as the content" — the table then ran past
      // the window edge with nothing to scroll. Measuring the clipping box we live in makes both
      // ends the same: the page stops at the visible edge and the card, not the page, scrolls.
      useEffect(() => {
        const el = rootRef.current
        if (el === null || typeof ResizeObserver === 'undefined' || typeof window === 'undefined') return undefined
        const fit = () => {
          const rect = el.getBoundingClientRect()
          let node = el.parentElement
          while (node !== null) {
            const style = window.getComputedStyle(node)
            if (style.overflowY !== 'visible' || style.overflowX !== 'visible') break
            node = node.parentElement
          }
          const edge =
            node === null
              ? window.innerHeight
              : node.getBoundingClientRect().bottom - (Number.parseFloat(window.getComputedStyle(node).paddingBottom) || 0)
          const next = Math.floor(edge - rect.top)
          if (next < 160) return
          setRoom((old) => (Math.abs(old - next) <= 2 ? old : next))
        }
        fit()
        const observer = new ResizeObserver(fit)
        observer.observe(el)
        if (el.parentElement !== null) observer.observe(el.parentElement)
        window.addEventListener('resize', fit)
        return () => {
          observer.disconnect()
          window.removeEventListener('resize', fit)
        }
      }, [])

      // The page opens on the cached verdict; checking upstream stays an explicit click so
      // opening settings never spends the GitHub quota.
      const load = useCallback(async () => {
        setPhase('loading')
        setError('')
        try {
          const answer = await getState(workspace, 'all')
          if (!alive.current) return
          setData(answer)
          setPhase('ready')
        } catch (failure) {
          if (!alive.current) return
          setError(String(failure?.message ?? failure))
          setPhase('error')
        }
      }, [workspace])

      // The quota is only asked for when the token field is opened: opening the page must never
      // spend a GitHub request on its own.
      const loadToken = useCallback(async () => {
        try {
          const answer = await readJson(
            await fetch(`${BASE}/info`, { cache: 'no-store', credentials: 'same-origin' }),
          )
          if (!alive.current) return
          setTokenInfo(answer)
          // An older host answers /info without the feature list: the write route is not there yet,
          // so say so before someone pastes a token that cannot be saved.
          const features = Array.isArray(answer.features) ? answer.features : []
          if (!features.includes('token')) {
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

      const openToken = useCallback(() => {
        setTokenOpen(true)
        setTokenMsg('')
        setTokenMsgWarn(false)
        void loadToken()
      }, [loadToken])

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

      const check = useCallback(async () => {
        setChecking(true)
        setError('')
        setNote('')
        try {
          const answer = await post('/check', workspace, {}, 'all')
          if (!alive.current) return
          setData(answer)
          setPhase('ready')
          if (typeof answer.note === 'string' && answer.note !== '') setNote(answer.note)
        } catch (failure) {
          if (!alive.current) return
          setError(String(failure?.message ?? failure))
        } finally {
          if (alive.current) setChecking(false)
        }
      }, [workspace])

      const update = useCallback(
        async (slugs) => {
          setUpdating(true)
          setConfirming(false)
          setError('')
          setNote('')
          try {
            const outcome = await post('/update', workspace, { slugs: slugs ?? [] }, 'all')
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

      const openPath = useCallback(async (target) => {
        try {
          await post('/open', workspace, { target })
        } catch (failure) {
          setError(String(failure?.message ?? failure))
        }
      }, [workspace])

      useEffect(() => {
        void load()
      }, [load])

      const rows = useMemo(() => flattenOf(data), [data])
      const total = data !== null && typeof data.total === 'number' ? data.total : rows.length
      const updates = data !== null && typeof data.updates === 'number' ? data.updates : 0
      const checkedAt = data === null ? '' : clockOf(data.checkedAt)
      const repos = useMemo(() => {
        const seen = new Map()
        for (const row of rows) {
          if (row.repoLabel === '') continue
          seen.set(row.repoLabel, (seen.get(row.repoLabel) ?? 0) + 1)
        }
        return [...seen.entries()].sort((left, right) => right[1] - left[1])
      }, [rows])

      const needle = query.trim().toLowerCase()
      const shown = rows.filter((row) => {
        if (repo !== '' && row.repoLabel !== repo) return false
        if (state !== '' && row.status !== state) return false
        if (needle === '') return true
        const haystack = [row.slug, row.zh?.name ?? '', row.zh?.description ?? '', row.summary, row.repoLabel]
          .join(' ')
          .toLowerCase()
        return haystack.includes(needle)
      })

      const meta = [
        t('hubCount', { total: String(total) }),
        t('metaUpdates', { updates: String(updates) }),
        checkedAt === '' ? t('metaUnchecked') : t('metaChecked', { at: checkedAt }),
      ].join(' · ')

      const column = (key, text) => h('th', { className: 'dsh-th', key }, text)

      const header = h(
        'div',
        { className: 'dsh-head' },
        h(
          'div',
          { className: 'dsh-titles' },
          h('h1', { className: 'dsh-title' }, t('hubTitle')),
          h('p', { className: 'dsh-sub' }, t('hubSubtitle')),
        ),
        h(
          'div',
          { className: 'dsh-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-btn',
              disabled: checking || updating,
              onClick: () => {
                void check()
              },
            },
            checking ? t('checking') : t('refresh'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-btn',
              'aria-expanded': tokenOpen,
              onClick: () => {
                if (tokenOpen) setTokenOpen(false)
                else openToken()
              },
            },
            t('tokenOpen'),
          ),
          updates > 0 || updating
            ? confirming
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-btn dsh-btn-primary',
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
                    className: 'dsh-btn dsh-btn-primary',
                    disabled: updating || checking,
                    onClick: () => {
                      setConfirming(true)
                    },
                  },
                  updating ? t('updating') : t('updateAll'),
                )
            : null,
          confirming
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-btn',
                  onClick: () => {
                    setConfirming(false)
                  },
                },
                t('cancel'),
              )
            : null,
        ),
      )

      const filters = h(
        'div',
        { className: 'dsh-filters' },
        h('input', {
          className: 'dsh-input',
          type: 'search',
          value: query,
          placeholder: t('hubSearch'),
          'aria-label': t('hubSearch'),
          onChange: (event) => {
            setQuery(event.target.value)
          },
        }),
        h(
          'select',
          {
            className: 'dsh-select',
            value: repo,
            'aria-label': t('hubAllRepos'),
            onChange: (event) => {
              setRepo(event.target.value)
            },
          },
          h('option', { value: '' }, t('hubAllRepos')),
          ...repos.map(([label, count]) => h('option', { value: label, key: label }, `${label} · ${count}`)),
        ),
        h(
          'select',
          {
            className: 'dsh-select',
            value: state,
            'aria-label': t('hubAllStatus'),
            onChange: (event) => {
              setState(event.target.value)
            },
          },
          h('option', { value: '' }, t('hubAllStatus')),
          h('option', { value: 'stale' }, t('statusStale')),
          h('option', { value: 'fresh' }, t('statusFresh')),
          h('option', { value: 'unknown' }, t('statusUnknown')),
          h('option', { value: 'local' }, t('statusLocal')),
        ),
        h('span', { className: 'dsh-meta' }, meta),
      )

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

      const tokenPanel = tokenOpen
        ? h(
            'div',
            { className: 'dsh-token', key: 'token' },
            h(
              'div',
              { className: 'dsh-token-head' },
              t('tokenTitle'),
              h('span', { className: 'dsh-token-state' }, tokenStateText()),
            ),
            h(
              'div',
              { className: 'dsh-token-row' },
              h('input', {
                className: 'dsh-input',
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
                'button',
                {
                  type: 'button',
                  className: 'dsh-btn dsh-btn-primary',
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
                  className: 'dsh-btn',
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
                  className: 'dsh-btn',
                  onClick: () => {
                    setTokenOpen(false)
                  },
                },
                t('tokenClose'),
              ),
            ),
            h(
              'div',
              { className: 'dsh-token-more' },
              h('span', null, `${t('tokenGetHint')} `),
              h(
                'a',
                {
                  className: 'dsh-token-link',
                  href: TOKEN_URL_CLASSIC,
                  target: '_blank',
                  rel: 'noreferrer',
                  title: t('tokenGetTitle'),
                },
                t('tokenGetLink'),
              ),
              h('span', null, ' · '),
              h(
                'a',
                {
                  className: 'dsh-token-link',
                  href: TOKEN_URL_FINE,
                  target: '_blank',
                  rel: 'noreferrer',
                  title: t('tokenGetFineTitle'),
                },
                t('tokenGetFine'),
              ),
            ),
            h('div', { className: 'dsh-token-hint' }, t('tokenHint')),
            tokenInfo !== null && tokenInfo.tokenSource === 'file' && (tokenInfo.envToken ?? '') !== ''
              ? h('div', { className: 'dsh-token-hint' }, t('tokenEnvAlso', { name: tokenInfo.envToken }))
              : null,
            tokenMsg === ''
              ? null
              : h('div', { className: `dsh-token-msg${tokenMsgWarn ? ' dsh-token-msg-warn' : ''}` }, tokenMsg),
          )
        : null

      const bodyOf = () => {
        if (phase === 'loading' && data === null) return h('div', { className: 'dsh-empty' }, t('checking'))
        if (phase === 'error' && data === null) {
          return h(
            'div',
            { className: 'dsh-empty' },
            h('span', null, t('failed', { error })),
            h('button', { type: 'button', className: 'dsh-btn', onClick: () => void load() }, t('retry')),
          )
        }
        if (total === 0) {
          return h('div', { className: 'dsh-empty' }, h('span', null, t('empty')), h('span', null, t('emptyHint')))
        }
        if (shown.length === 0) return h('div', { className: 'dsh-empty' }, t('hubNoMatch'))
        return h(
          'table',
          { className: 'dsh-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              column('skill', t('hubColSkill')),
              column('name', t('hubColName')),
              column('repo', t('hubColRepo')),
              column('state', t('hubColStatus')),
              column('where', t('hubColWhere')),
              column('updated', t('hubColUpdated')),
            ),
          ),
          h(
            'tbody',
            null,
            ...shown.map((row) => {
              const statusClass =
                row.status === 'stale' ? ' dsh-state-stale' : row.status === 'fresh' ? ' dsh-state-fresh' : ''
              const title = row.zh?.description || row.summary || row.slug
              const where =
                row.locationKind === 'workspace' && row.location !== ''
                  ? row.location
                  : t('hubWhereUser')
              return h(
                'tr',
                { className: 'dsh-tr', key: `${row.groupKey}:${row.slug}` },
                h(
                  'td',
                  { className: 'dsh-td' },
                  h(
                    'div',
                    { className: 'dsh-skill' },
                    h('span', { className: 'dsh-slug', title }, row.slug),
                    (title === row.slug ? null : h('span', { className: 'dsh-desc', title }, title)),
                  ),
                ),
                h('td', { className: 'dsh-td' }, h('span', { className: 'dsh-zh', title: row.zh?.description ?? '' }, row.zh?.name ?? '')),
                h(
                  'td',
                  { className: 'dsh-td' },
                  row.repoUrl === ''
                    ? h('span', { className: 'dsh-state' }, t('groupLocal'))
                    : h(
                        'a',
                        { className: 'dsh-repo', href: row.repoUrl, target: '_blank', rel: 'noreferrer', title: t('openRepo') },
                        GithubMark(12),
                        row.repoLabel,
                      ),
                ),
                h(
                  'td',
                  { className: 'dsh-td' },
                  h(
                    'span',
                    { className: `dsh-state${statusClass}` },
                    t(statusKeyOf(row.status)),
                    row.status === 'stale'
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-btn',
                            style: { marginLeft: '8px', height: '24px', padding: '0 8px', fontSize: '12px' },
                            disabled: updating,
                            onClick: () => {
                              void update([row.slug])
                            },
                          },
                          updating ? t('updating') : t('update'),
                        )
                      : null,
                  ),
                ),
                h('td', { className: 'dsh-td' }, h('span', { className: 'dsh-state' }, where)),
                h('td', { className: 'dsh-td' }, h('span', { className: 'dsh-state' }, row.updatedAt === '' ? t('hubNoUpdated') : row.updatedAt)),
              )
            }),
          ),
        )
      }

      return h(
        'div',
        { className: 'dsh-root', ref: rootRef, style: room === 0 ? undefined : { height: `${room}px` } },
        h('style', null, CSS),
        header,
        filters,
        tokenPanel,
        error === '' ? null : h('div', { className: 'dsh-note dsh-note-error' }, error),
        note === '' ? null : h('div', { className: 'dsh-note' }, note),
        h('div', { className: 'dsh-card' }, bodyOf()),
        h(
          'div',
          { className: 'dsh-foot' },
          h('button', { type: 'button', className: 'dsh-link dsh-btn', onClick: () => void openPath('labels') }, t('hubOpenLabels')),
        ),
      )
    }

    // The script ran. If the host only ever sees this stage, the plugin activated no further —
    // most likely dsh-better-sidebar never provided its service.
    reportClient(false, 'factory')

    return {
      inject: ['betterSidebar', 'slots'],
      apply(ctx) {
        const { t, dispose } = createTranslate(ctx)
        ctx.effect(() => dispose, `${PACKAGE}: locale`)

        const slots = ctx.slots
        const hasSlots = slots !== undefined && slots !== null && typeof slots.register === 'function'

        // 技能库的另外两个入口都只是 slot 注册，不改 DSH 本体：拔掉插件，入口就消失。
        function registerSettingsSection() {
          if (!hasSlots || typeof slots.inject !== 'function') return
          try {
            ctx.effect(
              () =>
                slots.inject('settings.section', () =>
                  slots.register(
                    { name: 'settings.section', id: PACKAGE, order: HUB_SETTINGS_ORDER, label: () => t('hubTitle') },
                    () => h(HubPage, { t, view: 'settings' }),
                  ),
                ),
              `${PACKAGE}: settings section`,
            )
            // 左栏那一行的小图标：和页面同一个 id，宿主按 id 配对。
            ctx.effect(
              () =>
                slots.inject('settings.section.icon', () =>
                  slots.register({ name: 'settings.section.icon', id: PACKAGE, order: HUB_SETTINGS_ORDER }, (props) =>
                    SkillsMark(props !== null && typeof props === 'object' && typeof props.size === 'number' ? props.size : 16),
                  ),
                ),
              `${PACKAGE}: settings section icon`,
            )
          } catch (error) {
            console.warn(`[${PACKAGE}] settings section refused: ${error?.message ?? error}`)
          }
        }

        // 左侧栏那一行 + 它打开的整页。两者同进同退：没有 main 页，行点了也是空的。
        function registerSidebarPage() {
          if (!hasSlots || typeof slots.inject !== 'function') return
          try {
            ctx.effect(
              () =>
                slots.inject('sidebar.panellist', () => {
                  const page = slots.register({ name: 'main', key: PACKAGE }, () => h(HubPage, { t, view: 'page' }))
                  const row = slots.register(
                    { name: 'sidebar.panellist', id: PACKAGE, order: HUB_PANEL_ORDER, label: () => t('hubTitle') },
                    (props) => SkillsMark(props !== null && typeof props === 'object' && typeof props.size === 'number' ? props.size : 16),
                  )
                  return () => {
                    if (typeof row === 'function') row()
                    if (typeof page === 'function') page()
                  }
                }),
              `${PACKAGE}: sidebar page`,
            )
          } catch (error) {
            console.warn(`[${PACKAGE}] sidebar page refused: ${error?.message ?? error}`)
          }
        }

        registerSettingsSection()
        registerSidebarPage()

        const sidebar = ctx.get('betterSidebar') ?? ctx.betterSidebar
        if (sidebar === undefined || sidebar === null || typeof sidebar.registerTab !== 'function') {
          console.warn(`[${PACKAGE}] better-sidebar is not running: the skills tab cannot be registered`)
          reportClient(false, 'no-service')
          return
        }
        const disposeTab = sidebar.registerTab({
          id: PACKAGE,
          title: () => t('hubTitle'),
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
