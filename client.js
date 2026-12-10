/**
 * Client half of @qiaoxingchong/dsh-skills-panel: the left-sidebar global panel page that
 * shows the skills table (grouped by the GitHub repo each skill was installed from, with
 * an upstream check and one-click update).
 */
// The loader keys modules by package name: after the scoped rename this id has to be the
// full package name, or the host has no module that matches the package it booted with and
// the panel row never gets registered.
window.__ModuleLoader__.load({
  id: '@qiaoxingchong/dsh-skills-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    // 短名只当 slot 行 id、日志前缀和 locale 键用；模块 id（上面那行 scoped 名）才是包名。
    // 两者故意不同：行 id 是用户在左侧栏里认的那一行，换包名不该把它换掉。
    const PACKAGE = 'dsh-skills-panel'
    const BASE = '/dsh-skills-panel'
    /** 一键去 GitHub 生成令牌：classic 默认勾上 public_repo（只读公开仓库就够了）。 */
    const TOKEN_URL_CLASSIC = 'https://github.com/settings/tokens/new?scopes=public_repo&description=dsh-skills-panel'
    /** fine-grained 那条要手动点权限，所以只开入口、不预填。 */
    const TOKEN_URL_FINE = 'https://github.com/settings/personal-access-tokens/new'
    /** 左侧栏页面列表：与插件市场、上下文洞察同一层。 */
    const HUB_PANEL_ORDER = 45

    const GITHUB_PATH =
      'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z'

    const DICT_ZH = {
      refresh: '检查更新',
      translate: '补中文',
      translating: '翻译中…',
      translateTitle: '只补还没有中文标签的技能：用默认模型翻一遍，不查 GitHub、不花额度',
      translateDone: '补了 {done} 条中文标签。',
      translatePartial: '补了 {done} 条，还有 {pending} 个没翻完，再点一次接着补。',
      translateNothing: '每个技能都已经有中文标签了。',
      translateFailed: '翻译失败：{error}；还有 {pending} 个没标签。',
      translateStale: '宿主是旧版，没有补翻译的接口；完全退出 DSH 再启动一次。',
      checking: '检查中…',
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
      hubTitle: '能力库',
      hubSubtitle: '本机技能与 MCP 服务器：看清单、状态与工具',
      tabSkills: '技能',
      tabMcp: 'MCP',
      hubSearch: '搜索技能',
      hubPath: '技能路径',
      hubPathAll: '全部路径',
      hubPathTitle: '按技能目录筛：选哪个目录，就只列那个目录里的技能',
      hubAllRepos: '全部来源',
      hubAllStatus: '全部状态',
      hubColSkill: '技能',
      hubColName: '中文名',
      hubColRepo: '来源仓库',
      hubColStatus: '状态',
      hubColUpdated: '更新时间',
      hubOpenLabels: '打开标签文件',
      hubCount: '共 {total} 个',
      hubCountOf: '共 {shown}/{total} 个',
      hubNoMatch: '没有匹配的技能',
      hubEmptyRoot: '这个目录里没有技能',
      hubNoUpdated: '—',
      // MCP 只读视图
      mcpRefresh: '刷新',
      mcpLoading: '正在读 MCP 状态…',
      mcpNone: '这个宿主的版本没有 MCP 服务',
      mcpNoneHint: '需要带 mcp-manager 的 DSH；技能页不受影响。',
      mcpEmpty: '还没有配置 MCP 服务器',
      mcpEmptyHint: '配置在 {path}',
      mcpFailed: '读 MCP 状态失败：{error}',
      mcpRetry: '重试',
      mcpReadonly: '只读：不改配置、不启停、不调用工具',
      mcpAt: '刷新于 {at}',
      mcpFieldState: '状态',
      mcpFieldTools: '工具数',
      mcpFieldSince: '连接时间',
      mcpFieldFrom: '来源',
      mcpFromConfig: '配置登记',
      mcpFromRuntime: '运行时注册',
      mcpStateConnected: '已连接',
      mcpStateConnecting: '连接中',
      mcpStateReconnecting: '重连中',
      mcpStateWaiting: '等凭据',
      mcpStateFailed: '失败',
      mcpStateDisabled: '已停用',
      mcpStateUnknown: '未知',
      mcpSubConnected: '{n} 个工具',
      mcpSubConnecting: '正在握手',
      mcpSubReconnecting: '第 {n} 次',
      mcpSubWaiting: '引用的凭据在 ~/.dsh/.credentials.yaml 里没有',
      mcpSubFailedLoad: '加载失败：起不来或握手超时',
      mcpSubFailedCleanup: '收尾失败，可能留下僵尸进程',
      mcpSubDisabled: '配置里被 disabled',
      probeTools: '展开工具',
      probeHint: '会临时启动这台服务器连一次，用完关掉',
      probeBusy: '连接中…',
      probeCount: '{n} 个工具 · {ms} ms',
      probeCached: '60 秒内缓存',
      probeError: '探针失败：{error}',
      probeFilter: '过滤工具名',
      probeEmpty: '这台没有暴露工具',
      probeTruncated: '已到 {n} 个上限，还有更多没列出来',
      probeInfo: '{name} v{version}',
      mcpNoValue: '—',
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
      refresh: 'Check for updates',
      translate: 'Fill Chinese',
      translating: 'Translating…',
      translateTitle: 'Translate only the skills with no Chinese label yet; no GitHub call, no quota spent',
      translateDone: 'Added {done} Chinese labels.',
      translatePartial: 'Added {done}; {pending} left — press it again to continue.',
      translateNothing: 'Every skill already has a Chinese label.',
      translateFailed: 'Translation failed: {error}; {pending} still unlabelled.',
      translateStale: 'The host is older and has no translate route; quit DSH completely and start it again.',
      checking: 'Checking…',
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
      hubTitle: 'Capabilities',
      hubSubtitle: 'Local skills and MCP servers: inventory, state and tools',
      tabSkills: 'Skills',
      tabMcp: 'MCP',
      hubSearch: 'Search skills',
      hubPath: 'Skill path',
      hubPathAll: 'All paths',
      hubPathTitle: 'Filter by skill folder: pick a folder to list only the skills inside it',
      hubAllRepos: 'All sources',
      hubAllStatus: 'All states',
      hubColSkill: 'Skill',
      hubColName: '中文名',
      hubColRepo: 'Source repo',
      hubColStatus: 'State',
      hubColUpdated: 'Updated',
      hubOpenLabels: 'Open label file',
      hubCount: '{total} skills',
      hubCountOf: '{shown}/{total} skills',
      hubNoMatch: 'No matching skill',
      hubEmptyRoot: 'No skill in this folder',
      hubNoUpdated: '—',
      // MCP read-only view
      mcpRefresh: 'Refresh',
      mcpLoading: 'Reading MCP state…',
      mcpNone: 'This Host has no MCP service',
      mcpNoneHint: 'Needs a DSH with mcp-manager; the skills tab is unaffected.',
      mcpEmpty: 'No MCP server configured yet',
      mcpEmptyHint: 'Configured in {path}',
      mcpFailed: 'Cannot read MCP state: {error}',
      mcpRetry: 'Retry',
      mcpReadonly: 'Read-only: no config edits, no enable/disable, no tool calls',
      mcpAt: 'refreshed {at}',
      mcpFieldState: 'State',
      mcpFieldTools: 'Tools',
      mcpFieldSince: 'Connected',
      mcpFieldFrom: 'From',
      mcpFromConfig: 'config',
      mcpFromRuntime: 'registered at runtime',
      mcpStateConnected: 'connected',
      mcpStateConnecting: 'connecting',
      mcpStateReconnecting: 'reconnecting',
      mcpStateWaiting: 'waiting for credentials',
      mcpStateFailed: 'failed',
      mcpStateDisabled: 'disabled',
      mcpStateUnknown: 'unknown',
      mcpSubConnected: '{n} tools',
      mcpSubConnecting: 'handshaking',
      mcpSubReconnecting: 'attempt {n}',
      mcpSubWaiting: 'a referenced credential is missing from ~/.dsh/.credentials.yaml',
      mcpSubFailedLoad: 'load failed: would not start, or the handshake timed out',
      mcpSubFailedCleanup: 'cleanup failed; a stray process may be left behind',
      mcpSubDisabled: 'disabled in its config row',
      probeTools: 'List tools',
      probeHint: 'Starts this server once, lists its tools, then closes it',
      probeBusy: 'Connecting…',
      probeCount: '{n} tools · {ms} ms',
      probeCached: 'cached for 60s',
      probeError: 'Probe failed: {error}',
      probeFilter: 'Filter tool names',
      probeEmpty: 'This server exposes no tools',
      probeTruncated: 'Stopped at the {n} cap; more were not listed',
      probeInfo: '{name} v{version}',
      mcpNoValue: '—',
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

    const CSS = `
/* 技能库：左侧栏全局面板的宽表（唯一入口）。卡片自己滚，表头 sticky，页脚常驻。 */
.dsh-root{box-sizing:border-box;display:flex;flex-direction:column;gap:12px;height:100%;min-height:0;padding:20px 24px 32px;overflow:hidden;color:var(--dsw-alias-label-primary)}
.dsh-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}
.dsh-titles{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}
.dsh-title{margin:0;font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.2px}
.dsh-sub{margin:0;font-size:13px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dsh-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-input,.dsh-select{box-sizing:border-box;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.dsh-input{flex:1 1 220px;min-width:160px}
/* 路径下拉：选项是目录，允许比别的下拉宽一点，但不吃满整行。 */
.dsh-select-path{flex:0 1 auto;max-width:320px;min-width:150px}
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
/* 技能名跟表格其他字同一套字体（不吃等宽），靠成功绿 + 字重分出来，不再有单独一种字形。 */
.dsh-slug{font-size:13px;font-weight:500;color:var(--dsw-alias-state-success-primary)}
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
/* Tab：页内两个面（技能 / MCP），左侧栏仍是一行。 */
.dsh-tabs{display:inline-flex;gap:4px;padding:3px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:10px;align-self:flex-start}
.dsh-tab{height:26px;padding:0 14px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer}
.dsh-tab:hover{color:var(--dsw-alias-label-primary)}
.dsh-tab.is-on{background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.35)}
/* MCP：左列表 + 右详情（主从）。 */
.dsh-mcp{flex:1 1 auto;min-height:0;display:flex;align-items:flex-start;gap:10px}
.dsh-mcp-list{width:220px;flex:none;max-height:100%;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.dsh-mcp-item{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);cursor:pointer;font-size:13px}
.dsh-mcp-item:last-child{border-bottom:0}
.dsh-mcp-item:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-3))}
.dsh-mcp-item.is-on{background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2));box-shadow:inset 2px 0 0 var(--dsw-alias-state-success-primary)}
.dsh-mcp-item.is-off{opacity:.62}
.dsh-mcp-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-mcp-count{margin-left:auto;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}
.dsh-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-label-tertiary)}
.dsh-dot-ok{background:var(--dsw-alias-state-success-primary)}
.dsh-dot-warn{background:var(--dsw-alias-state-warn-primary)}
.dsh-dot-bad{background:var(--dsw-alias-state-error-primary)}
.dsh-dot-idle{background:var(--dsw-alias-link,var(--dsw-alias-brand-primary))}
.dsh-mcp-detail{flex:1 1 auto;min-width:0;max-height:100%;overflow:auto;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);display:flex;flex-direction:column;gap:12px}
.dsh-mcp-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dsh-mcp-head .dsh-slug{font-size:15px}
.dsh-badge{font-size:11.5px;padding:1px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsh-badge-ok{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}
.dsh-badge-warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}
.dsh-badge-bad{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}
.dsh-kv{display:grid;grid-template-columns:96px minmax(0,1fr);gap:6px 12px;margin:0;font-size:12.5px}
.dsh-kv dt{color:var(--dsw-alias-label-tertiary)}
.dsh-kv dd{margin:0;color:var(--dsw-alias-label-secondary);word-break:break-word}
.dsh-probe{display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px dashed var(--dsw-alias-border-l1)}
.dsh-probe-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dsh-probe-filter{flex:0 1 240px;min-width:150px}
.dsh-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:180px;overflow:auto}
.dsh-chip{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.05));border-radius:6px;padding:2px 8px}
.dsh-faint{font-size:12px;color:var(--dsw-alias-label-tertiary)}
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

    function reportClient(entryLive, stage) {
      try {
        void fetch(`${BASE}/hello`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'x-skills-panel': '1' },
          body: JSON.stringify({
            entry: entryLive,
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

    /* ── 技能库：左侧栏全局面板的宽表，唯一的入口 ──────────────────── */

    /** 一组行按某个字段计数（空值不算）：来源仓库下拉和技能路径下拉共用这一个口径。 */
    function tallyOf(rows, pick) {
      const counts = new Map()
      for (const row of rows) {
        const key = pick(row)
        if (key === '') continue
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
      return counts
    }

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
            root: typeof item.root === 'string' ? item.root : '',
            rootLabel: typeof item.rootLabel === 'string' ? item.rootLabel : '',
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
      const [translating, setTranslating] = useState(false)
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
      const [root, setRoot] = useState('')
      const [repo, setRepo] = useState('')
      const [state, setState] = useState('')
      const [room, setRoom] = useState(0)
      // MCP 那一面：一个对象装五个字段，省得往 useState 列表中间插位置（hub-smoke 按位置种值）。
      // tab: 'skills' | 'mcp'; phase: 'idle' | 'loading' | 'ready' | 'error';
      // open: 左列表选中的服务器; probes: name -> 探针结果; busy: 正在探的 name; filter: 工具过滤词。
      const [view, setView] = useState({
        tab: 'skills',
        mcp: null,
        phase: 'idle',
        error: '',
        at: '',
        open: '',
        probes: {},
        busy: '',
        filter: '',
      })
      const patchView = useCallback((patch) => {
        setView((old) => ({ ...old, ...patch }))
      }, [])
      const alive = useRef(true)
      const rootRef = useRef(null)

      useEffect(() => {
        alive.current = true
        return () => {
          alive.current = false
        }
      }, [])

      // How much of the page is actually on screen. The host may drop this view into a box with a
      // definite height (`height:100%` means something there) or into an auto-height wrapper, where
      // `height:100%` silently means "as tall as the content" and the table runs past the window
      // edge with nothing to scroll. Measuring the clipping box we live in makes both ends the
      // same: the page stops at the visible edge and the card, not the page, scrolls.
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

      // 只补中文标签：POST /translate 用默认模型翻一遍缺标签的技能，不碰 GitHub 额度、
      // 不改 SKILL.md（结果落到侧置的 labels.json）。一次最多 25 条，没翻完再点一次。
      const translate = useCallback(async () => {
        setTranslating(true)
        setError('')
        setNote('')
        try {
          const answer = await post('/translate', workspace, {}, 'all')
          if (!alive.current) return
          if (answer.state !== undefined) setData(answer.state)
          setPhase('ready')
          const result = answer.translation !== null && typeof answer.translation === 'object' ? answer.translation : {}
          const done = typeof result.translated === 'number' ? result.translated : 0
          const pending = typeof result.pending === 'number' ? result.pending : 0
          if (result.ok === false && typeof result.error === 'string' && result.error !== '') {
            setNote(t('translateFailed', { error: result.error, pending: String(pending) }))
          } else if (done === 0 && pending === 0) {
            setNote(t('translateNothing'))
          } else if (pending > 0) {
            setNote(t('translatePartial', { done: String(done), pending: String(pending) }))
          } else {
            setNote(t('translateDone', { done: String(done) }))
          }
        } catch (failure) {
          if (!alive.current) return
          const raw = String(failure?.message ?? failure)
          setError(raw === '404' || raw === '405' || raw === 'empty' ? t('translateStale') : raw)
        } finally {
          if (alive.current) setTranslating(false)
        }
      }, [t, workspace])

      // MCP 那一面：list() 是纯内存读，进 tab 拉一次就够，不轮询（状态是用户操作引起的）。
      const loadMcp = useCallback(async () => {
        patchView({ phase: 'loading', error: '' })
        try {
          const answer = await readJson(await fetch(`${BASE}/mcp`, { cache: 'no-store', credentials: 'same-origin' }))
          if (!alive.current) return
          patchView({ mcp: answer, phase: 'ready', at: clockOf(new Date().toISOString()), open: '' })
        } catch (failure) {
          if (!alive.current) return
          const raw = String(failure?.message ?? failure)
          // 旧宿主没有这条路由：和"有 mcpManager 但一台没配"必须分开说。
          if (raw === '404' || raw === '405') patchView({ mcp: { ok: true, mcp: false, servers: [] }, phase: 'ready', at: '' })
          else patchView({ phase: 'error', error: raw })
        }
      }, [patchView])

      // 探针会临时起一次连接（可能拉起进程），所以只挂在按钮上，结果按 name 缓存到本次会话。
      const probeServer = useCallback(
        async (name) => {
          patchView({ busy: name })
          try {
            const answer = await readJson(
              await fetch(`${BASE}/mcp/probe?name=${encodeURIComponent(name)}`, { cache: 'no-store', credentials: 'same-origin' }),
            )
            if (!alive.current) return
            setView((old) => ({ ...old, busy: '', probes: { ...old.probes, [name]: answer } }))
          } catch (failure) {
            if (!alive.current) return
            const raw = String(failure?.message ?? failure)
            setView((old) => ({
              ...old,
              busy: '',
              probes: { ...old.probes, [name]: { ok: false, error: raw } },
            }))
          }
        },
        [patchView],
      )

      useEffect(() => {
        if (view.tab !== 'mcp') return
        if (view.mcp !== null || view.phase === 'loading') return
        void loadMcp()
      }, [loadMcp, view.mcp, view.phase, view.tab])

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
      const repos = useMemo(
        () => [...tallyOf(rows, (row) => row.repoLabel).entries()].sort((left, right) => right[1] - left[1]),
        [rows],
      )

      // 路径下拉的选项：宿主扫过的技能目录（`~/.agents/skills`、`~/.dsh/skills`、工作区的同名
      // 目录），每个带一条「这个目录里现在有几条技能」，和表格用的是同一个计数。
      const places = useMemo(() => {
        const listed = data !== null && Array.isArray(data.places) ? data.places : []
        const counts = tallyOf(rows, (row) => row.root)
        const found = []
        const seen = new Set()
        const push = (path, label) => {
          if (path === '' || seen.has(path)) return
          seen.add(path)
          found.push({ path, label: label !== '' ? label : path, count: counts.get(path) ?? 0 })
        }
        // 一行都没有 root 说明宿主还是旧版：不给一个筛不到任何东西的空下拉，列表照常能用。
        if (counts.size > 0) {
          for (const place of listed) {
            const one = place !== null && typeof place === 'object' ? place : {}
            push(typeof one.path === 'string' ? one.path : '', typeof one.label === 'string' ? one.label : '')
          }
        }
        for (const row of rows) push(row.root, row.rootLabel)
        return found
      }, [data, rows])

      // 扫到的目录可能变（工作区在不同的机器上打开、目录被删）：手里那条路径不在了就退回全部。
      useEffect(() => {
        if (root === '') return
        if (places.some((place) => place.path === root)) return
        setRoot('')
      }, [places, root])

      const needle = query.trim().toLowerCase()
      // 路径下拉只收窄现有行：选哪个目录，就只看那个目录里的技能（同名技能按首次扫到的目录算）。
      const shown = rows.filter((row) => {
        if (root !== '' && row.root !== root) return false
        if (repo !== '' && row.repoLabel !== repo) return false
        if (state !== '' && row.status !== state) return false
        if (needle === '') return true
        const haystack = [row.slug, row.zh?.name ?? '', row.zh?.description ?? '', row.summary, row.repoLabel]
          .join(' ')
          .toLowerCase()
        return haystack.includes(needle)
      })

      // 选中的目录本身有没有技能：决定筛空时说「这个目录里没有技能」还是「没有匹配的技能」。
      const rootCount = root === '' ? 0 : (places.find((place) => place.path === root)?.count ?? 0)

      const meta = [
        shown.length === total
          ? t('hubCount', { total: String(total) })
          : t('hubCountOf', { shown: String(shown.length), total: String(total) }),
        t('metaUpdates', { updates: String(updates) }),
        checkedAt === '' ? t('metaUnchecked') : t('metaChecked', { at: checkedAt }),
      ].join(' · ')

      const column = (key, text) => h('th', { className: 'dsh-th', key }, text)

      // 右上角的动作按 tab 分开：技能那边是检查/补中文/令牌，MCP 那边只有「刷新」。
      const skillActions = h(
        'div',
        { className: 'dsh-actions' },
        h(
            'button',
            {
              type: 'button',
              className: 'dsh-btn',
              disabled: checking || translating || updating,
              onClick: () => {
                void check()
              },
            },
            checking ? t('checking') : t('refresh'),
          ),
          // 只补中文标签：不查 GitHub、不花额度，检查更新之外的另一条路。
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-btn',
              title: t('translateTitle'),
              disabled: translating || checking || updating,
              onClick: () => {
                void translate()
              },
            },
            translating ? t('translating') : t('translate'),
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
                    disabled: updating || checking || translating,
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
      )

      const mcpActions = h(
        'div',
        { className: 'dsh-actions' },
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-btn',
            disabled: view.phase === 'loading',
            onClick: () => {
              void loadMcp()
            },
          },
          t('mcpRefresh'),
        ),
        view.at === '' ? null : h('span', { className: 'dsh-faint' }, t('mcpAt', { at: view.at })),
      )

      const header = h(
        'div',
        { className: 'dsh-head' },
        h(
          'div',
          { className: 'dsh-titles' },
          h('h1', { className: 'dsh-title' }, t('hubTitle')),
          h('p', { className: 'dsh-sub' }, t('hubSubtitle')),
        ),
        view.tab === 'mcp' ? mcpActions : skillActions,
      )

      const tabButton = (key, label) =>
        h(
          'button',
          {
            type: 'button',
            className: `dsh-tab${view.tab === key ? ' is-on' : ''}`,
            'aria-pressed': view.tab === key,
            onClick: () => {
              if (key === view.tab) return
              patchView({ tab: key, open: '', filter: '' })
            },
          },
          label,
        )

      const tabs = h('div', { className: 'dsh-tabs' }, tabButton('skills', t('tabSkills')), tabButton('mcp', t('tabMcp')))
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
        places.length === 0
          ? null
          : h(
              'select',
              {
                className: 'dsh-select dsh-select-path',
                value: root,
                'aria-label': t('hubPath'),
                title: t('hubPathTitle'),
                onChange: (event) => {
                  setRoot(event.target.value)
                },
              },
              h('option', { value: '' }, t('hubPathAll')),
              ...places.map((place) => h('option', { value: place.path, key: place.path }, `${place.label} · ${place.count}`)),
            ),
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
        if (shown.length === 0) {
          // 只有目录本身是空的才这么说；被搜索或来源/状态筛掉时仍是「没有匹配」。
          const emptyHere = root !== '' && rootCount === 0
          return h('div', { className: 'dsh-empty' }, emptyHere ? t('hubEmptyRoot') : t('hubNoMatch'))
        }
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
                h('td', { className: 'dsh-td' }, h('span', { className: 'dsh-state' }, row.updatedAt === '' ? t('hubNoUpdated') : row.updatedAt)),
              )
            }),
          ),
        )
      }

      // ── MCP：左列表 + 右详情（主从），只读 ──────────────────────────────
      const MCP_ORDER = ['failed', 'waiting-credentials', 'reconnecting', 'connecting', 'connected', 'disabled']
      const stateKeyOf = (state) => {
        if (state === 'connected') return 'mcpStateConnected'
        if (state === 'connecting') return 'mcpStateConnecting'
        if (state === 'reconnecting') return 'mcpStateReconnecting'
        if (state === 'waiting-credentials') return 'mcpStateWaiting'
        if (state === 'failed') return 'mcpStateFailed'
        if (state === 'disabled') return 'mcpStateDisabled'
        return 'mcpStateUnknown'
      }
      const badgeOf = (state) => {
        if (state === 'connected') return 'ok'
        if (state === 'connecting') return 'idle'
        if (state === 'reconnecting' || state === 'waiting-credentials') return 'warn'
        if (state === 'failed') return 'bad'
        return ''
      }
      const subOf = (server) => {
        if (server.state === 'connected') return t('mcpSubConnected', { n: String(server.toolCount ?? 0) })
        if (server.state === 'connecting') return t('mcpSubConnecting')
        if (server.state === 'reconnecting') return t('mcpSubReconnecting', { n: String(server.attempt ?? 0) })
        if (server.state === 'waiting-credentials') return t('mcpSubWaiting')
        if (server.state === 'failed') return server.reason === 'cleanup' ? t('mcpSubFailedCleanup') : t('mcpSubFailedLoad')
        if (server.state === 'disabled') return t('mcpSubDisabled')
        return ''
      }

      const mcpServers = useMemo(() => {
        const list = view.mcp !== null && Array.isArray(view.mcp.servers) ? view.mcp.servers : []
        const rank = (server) => {
          const index = MCP_ORDER.indexOf(server.state)
          return index < 0 ? MCP_ORDER.length : index
        }
        return [...list].sort((left, right) => rank(left) - rank(right) || String(left.name).localeCompare(String(right.name)))
      }, [view.mcp])

      const mcpBodyOf = () => {
        if (view.phase === 'error') {
          return h(
            'div',
            { className: 'dsh-empty' },
            h('span', null, t('mcpFailed', { error: view.error })),
            h('button', { type: 'button', className: 'dsh-btn', onClick: () => void loadMcp() }, t('mcpRetry')),
          )
        }
        if (view.mcp === null) return h('div', { className: 'dsh-empty' }, t('mcpLoading'))
        if (view.mcp.mcp !== true) {
          return h('div', { className: 'dsh-empty' }, h('span', null, t('mcpNone')), h('span', null, t('mcpNoneHint')))
        }
        if (mcpServers.length === 0) {
          return h(
            'div',
            { className: 'dsh-empty' },
            h('span', null, t('mcpEmpty')),
            h('span', { className: 'dsh-faint' }, t('mcpEmptyHint', { path: '~/.dsh/profiles/<profile>/cordis.patch.yml' })),
          )
        }
        const current = mcpServers.find((one) => one.name === view.open) ?? mcpServers[0]
        const inline = Array.isArray(current.tools) ? current.tools : []
        const probe = view.probes[current.name]
        const probing = view.busy === current.name
        const needle = view.filter.trim().toLowerCase()
        // 工具表给的清单优先（它是"现在真能调什么"）；探针结果只在表里没有这台时兜底。
        const tools =
          inline.length > 0 ? inline : probe !== undefined && probe.ok === true && Array.isArray(probe.tools) ? probe.tools : []
        const shownTools = needle === '' ? tools : tools.filter((one) => one.toLowerCase().includes(needle))
        const toolsCount =
          tools.length > 0 || current.state === 'connected' ? String(current.toolCount ?? inline.length ?? tools.length) : ''

        const list = h(
          'div',
          { className: 'dsh-mcp-list' },
          ...mcpServers.map((server) =>
            h(
              'div',
              {
                className: `dsh-mcp-item${server.name === current.name ? ' is-on' : ''}${server.state === 'disabled' ? ' is-off' : ''}`,
                key: server.name,
                role: 'button',
                tabIndex: 0,
                // 列表里只有一个颜色点：悬停用 title 补状态词与人话原因（读屏也拿得到）。
                title: subOf(server) === '' ? `${server.name} · ${t(stateKeyOf(server.state))}` : `${server.name} · ${t(stateKeyOf(server.state))} · ${subOf(server)}`,
                onClick: () => patchView({ open: server.name, filter: '' }),
              },
              h('span', { className: `dsh-dot${badgeOf(server.state) === '' ? '' : ` dsh-dot-${badgeOf(server.state)}`}` }),
              h('span', { className: 'dsh-mcp-name', title: server.name }, server.name),
              h('span', { className: 'dsh-mcp-count' }, server.state === 'connected' ? String(server.toolCount ?? 0) : t('mcpNoValue')),
            ),
          ),
        )

        const detail = h(
          'div',
          { className: 'dsh-mcp-detail' },
          h(
            'div',
            { className: 'dsh-mcp-head' },
            h('span', { className: 'dsh-slug' }, current.name),
            h('span', { className: `dsh-badge dsh-badge-${badgeOf(current.state)}` }, t(stateKeyOf(current.state))),
            current.configured === true ? h('span', { className: 'dsh-faint' }, t('mcpFromConfig')) : h('span', { className: 'dsh-faint' }, t('mcpFromRuntime')),
          ),
          h(
            'dl',
            { className: 'dsh-kv' },
            h('dt', null, t('mcpFieldState')),
            h('dd', null, subOf(current) || t('mcpNoValue')),
            h('dt', null, t('mcpFieldTools')),
            h('dd', null, toolsCount === '' ? t('mcpNoValue') : toolsCount),
            h('dt', null, t('mcpFieldSince')),
            h('dd', null, current.since === undefined || current.since === '' ? t('mcpNoValue') : current.since),
          ),
          h(
            'div',
            { className: 'dsh-probe' },
            h(
              'div',
              { className: 'dsh-probe-head' },
              // 工具表里有这台，就直接给清单（零代价）；表里没有，才值得起一次探针。
              tools.length > 0
                ? h('span', { className: 'dsh-faint' }, t('mcpSubConnected', { n: String(tools.length) }))
                : h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-btn',
                      title: t('probeHint'),
                      disabled: probing,
                      onClick: () => void probeServer(current.name),
                    },
                    probing ? t('probeBusy') : t('probeTools'),
                  ),
              probe !== undefined && probe.ok === true
                ? h('span', { className: 'dsh-faint' }, t('probeCount', { n: String(probe.tools?.length ?? 0), ms: String(probe.durationMs ?? 0) }))
                : null,
              probe !== undefined && probe.cached === true ? h('span', { className: 'dsh-faint' }, t('probeCached')) : null,
              probe !== undefined && probe.ok === true && probe.serverInfo !== undefined
                ? h('span', { className: 'dsh-faint' }, t('probeInfo', { name: probe.serverInfo.name, version: probe.serverInfo.version }))
                : null,
            ),
            probe !== undefined && probe.ok !== true
              ? h('div', { className: 'dsh-note dsh-note-error' }, t('probeError', { error: probe.error ?? '' }))
              : null,
            tools.length === 0
              ? null
              : h(
                  'div',
                  { className: 'dsh-probe' },
                  h('input', {
                    className: 'dsh-input dsh-probe-filter',
                    type: 'search',
                    value: view.filter,
                    placeholder: t('probeFilter'),
                    'aria-label': t('probeFilter'),
                    onChange: (event) => patchView({ filter: event.target.value }),
                  }),
                  h(
                    'div',
                    { className: 'dsh-chips' },
                    ...shownTools.map((one) => h('span', { className: 'dsh-chip', key: one }, one)),
                  ),
                  shownTools.length === 0 ? h('span', { className: 'dsh-faint' }, t('probeEmpty')) : null,
                  current.truncated === true ? h('span', { className: 'dsh-faint' }, t('probeTruncated', { n: '200' })) : null,
                ),
          ),
        )

        return h('div', { className: 'dsh-mcp' }, list, detail)
      }

      return h(
        'div',
        { className: 'dsh-root', ref: rootRef, style: room === 0 ? undefined : { height: `${room}px` } },
        h('style', null, CSS),
        header,
        tabs,
        view.tab === 'skills' ? filters : null,
        view.tab === 'skills' ? tokenPanel : null,
        error === '' ? null : h('div', { className: 'dsh-note dsh-note-error' }, error),
        note === '' ? null : h('div', { className: 'dsh-note' }, note),
        h('div', { className: 'dsh-card' }, view.tab === 'skills' ? bodyOf() : mcpBodyOf()),
        h(
          'div',
          { className: 'dsh-foot' },
          view.tab === 'skills'
            ? h('button', { type: 'button', className: 'dsh-link dsh-btn', onClick: () => void openPath('labels') }, t('hubOpenLabels'))
            : h('span', { className: 'dsh-faint' }, t('mcpReadonly')),
        ),
      )
    }

    // The script ran. If the host only ever sees this stage, the plugin activated no further —
    // most likely the host has no slots service.
    reportClient(false, 'factory')

    return {
      inject: ['slots'],
      apply(ctx) {
        const { t, dispose } = createTranslate(ctx)
        ctx.effect(() => dispose, `${PACKAGE}: locale`)

        const slots = ctx.slots
        if (slots === undefined || slots === null || typeof slots.register !== 'function') {
          console.warn(`[${PACKAGE}] the host has no slots service: the panel page cannot be registered`)
          reportClient(false, 'no-service')
          return
        }

        // One entry, and it is a slot registration: the left sidebar row plus the page it
        // opens. Nothing in DSH itself is touched: pull the plugin and both disappear.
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
          reportClient(true, 'registered')
        } catch (error) {
          console.warn(`[${PACKAGE}] sidebar page refused: ${error?.message ?? error}`)
          reportClient(false, 'refused')
        }
      },
    }
  },
})
