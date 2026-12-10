# MCP 只读诊断：本地能力页的第二个 tab

Status: 定稿 2026-12-10（`/grill-me` 三轮）· 页面定名**能力库** · UI 选型 **C 主从** · 三版原型存在 `prototype/mcp-panel` 分支的 `.scratch/mcp-readonly/prototype.html` · 决策见 [ADR 0007](../../docs/adr/0007-local-capabilities.md)

## 目标

在现有「技能库」面板里加一个 **MCP** tab，能回答三个问题：

1. 这台机器上有哪几台 MCP 服务器，各自连上没有？
2. 没连上的那台，卡在哪一步（加载失败 / 等凭据 / 停用）？
3. 连上的那台，到底暴露了哪些工具？

**只读**：不改配置、不启用停用、不重启、不调用工具。写与运维留给第二版。

## 为什么值得做

- DSH 自己没有 MCP 界面；运行时已经把状态送到手：`ctx.mcpManager.list()` 给 `{name, configured, status}`，`status.state` ∈ `connecting`/`connected`(+`toolCount`,`connectedAt`)/`reconnecting`(+`attempt`)/`waiting-credentials`/`failed`(+`reason`)/`disabled`。
- 插件市场里至少 6 个 MCP 管理插件（`dsh-mcp-manager-plus` 5429 下载、`dsh-mcp-skills-board`、`dsh-skills-mcp-manager`、`dsh-mcp-servers` 等），**都主打增删改表单**；没有一家把「为什么这台没连上」讲清楚，而这正是本插件面板的位置（同一页里技能也有「为什么它没升级」）。
- `probe(name)` 存在：临时起一次连接、列工具、关掉，`disabled` 的也能探；一次最多列 512 个工具名 / 16 页。

## 范围

**做**

- 页面标题与左侧栏显示名改成定名（待定，见「开放项」），页内两个 tab：技能 / MCP。
- MCP tab：服务器表（名字 / 传输 / 目标 / 状态 / 工具数 / 连接时间），按「要不要你管」排序。
- 行展开 → `probe()`：`serverInfo` + 工具名清单 + 本地过滤框 + 截断提示。
- 两种空态分开：宿主没有 MCP 服务（一句话，不画表）／有服务但 0 台配置（空表 + 配置文件路径）。
- 旧宿主降级：`/mcp` 404 或回 `mcp:false` 时，只影响 MCP tab，技能 tab 一行都不变。

**不做**

- 写 `cordis.patch.yml`、启用停用、增删改、`restart()`、在面板里调用工具、MCP 版本检查与一键更新、按工作区区分。

## 术语

新增进 `GLOSSARY.md`：**本地能力**（页面总称）、**MCP 服务器**、**服务器状态**（六个原文枚举）、**探针（Probe）**。原「技能库」收窄成技能 tab 的名字。

## 接口

### `GET /dsh-skills-panel/mcp`

纯内存读 `mcpManager.list()`，不联网、不扫盘、不缓存。

```json
{ "ok": true, "mcp": true, "at": "2026-12-10T01:02:03.000Z",
  "servers": [
    { "name": "forma", "source": "tools", "state": "connected", "toolCount": 4,
      "tools": ["eval", "export", "inspect", "tx"], "truncated": false },
    { "name": "render", "source": "manager", "configured": true, "state": "waiting-credentials",
      "tools": [], "truncated": false }
  ] }
```

- **两路数据源**：主体是**工具表**（`ctx.tools.view()` 里 `mcp__<服务器>__<工具>` 的名字，谁挂的都算），细节来自 **`mcpManager.list()`**（状态、重连次数、失败原因）。
- `source`: `tools`（只有工具表知道）/ `manager`（只有管理器知道，通常是没连上的）/ `both`
- `state`: `connecting` | `connected` | `reconnecting` | `waiting-credentials` | `failed` | `disabled` | `unknown`
- `failed` 带 `reason`（`load` | `cleanup`），`reconnecting` 带 `attempt`，`configured` 区分「配置登记」与「运行时注册」
- `tools` 直接给出（上限 200 个，超出时 `truncated: true` + `toolNames` 总数）：已连接的服务器**不需要探针**
- 两路都读不到（没有 `mcpManager` 且工具表里没有 mcp 工具）→ `{ "ok": true, "mcp": false, "servers": [] }`

**数据源修正（第一次实机验证时发现）**：只读 `mcpManager.list()` 会得到空列表，于是一台服务器都没有的假象。原因是这台机器的三台 MCP 全是**裸 `dsh-mcp-client` 行**（`windows-mcp-bridge`、`photocraft-mcp`、`forma-mcp`），`mcp-manager` 只管它自己 `config.servers` 里挂的那些，自然看不见。所以改成「工具表为准、管理器补细节」。

**接口修正（实现时发现）**：早先设计里的「传输 / 命令或 URL / env 变量名」三列**取消**。`list()` 与 `probe()` 都只给运行时视图（名字、状态、工具数、连接时间、serverInfo、工具名），传输与命令属于 `dsh-mcp-client` 行自己的配置——要拿就得解析 profile 的 `cordis.patch.yml`，那既脆弱（注释、`!!js` 标签、多层 patch 合并）又越界（读别人插件的配置）。收益是顺带消掉了凭据面：payload 里根本没有 `env` / `headers`。

### `GET /dsh-skills-panel/mcp/probe?name=<name>`

```json
{ "ok": true, "serverInfo": { "name": "Photocraft", "version": "1.4.0" },
  "tools": ["doc_new", "…"], "truncated": false, "remaining": 0 }
```

- `name` 必须匹配 `^[A-Za-z0-9_-]{1,32}$` **且**出现在当前 `list()` 里（不接受任意名字，避免被拿去做任意探测）
- 15 秒超时；结果缓存 60 秒；同一台在途复用同一个 promise（连点不会起第二个进程）
- 超时/失败回 `{ "ok": false, "error": "…" }`，不 500

## 界面

```
能力库
[技能] [MCP]                       ← 页内分段控件，不是宿主 tab
技能 tab：现有筛选行 + 宽表（不动），右上角仍是 检查更新 / 补中文 / GitHub 令牌
MCP tab：右上角只有「刷新」
        左：服务器列表（状态点 + 名字 + 工具数，停用压暗）
        右：选中那台的详情（状态 + 人话原因 / 工具数 / 连接时间 / 来源）
            下方「展开工具」→ serverInfo + 过滤框 + 工具名
```

- 排序：`failed` → `waiting-credentials` → `reconnecting` → `connecting` → `connected` → `disabled`；停用行整体压暗
- 列表里只有一个颜色点，状态词与人话原因挂在行 `title` 上（悬停可读，读屏也拿得到）；详情里固定显示选中那台的状态词
- 状态文案：已连接 / 连接中 / 重连中（第 N 次）/ 等凭据 / 失败 / 已停用，副行一句人话（如「引用的凭据在 `~/.dsh/.credentials.yaml` 里没有」）
- 已连接的服务器：详情里**直接列出工具**（来自工具表，零代价），不出现「展开工具」按钮
- 没连上的（管理器知道、工具表里没有）：才出现「展开工具」，提示「会临时启动这台服务器连一次，用完关掉」
- 进 MCP tab 拉一次，之后手动刷新；不轮询

## 降级三层

1. 宿主**不硬注入** `mcpManager`（`inject` 保持 `['webServer']`），请求时 `ctx.get('mcpManager')` —— 硬注入会让旧宿主上整个插件激活失败，技能面板跟着死。
2. 两路都取不到 → `mcp: false`，MCP tab 一句话说明，技能 tab 照旧。
3. 路由不存在（更旧宿主）→ 404 落到同一句话。

## 验收

1. 三台服务器各显示真实 `state` 与 `toolCount`，与 DSH 日志对得上
2. 断开的写具体原因，不是「断开」两个字
3. 已连接的服务器不点任何按钮就能看到工具名并本地过滤；没连上的才用探针；超上限时写明「还有 N 个没列」
4. 旧宿主上 MCP tab 说清楚、技能 tab 完全不受影响
5. `npm run check` 覆盖 MCP 表渲染与降级；CI 不连真实 MCP（用桩）

## 开放项

- 定名与选型已定：页面叫**能力库**，UI 用 **C 主从**。显示名改了，包名 `dsh-skills-panel` 与左侧栏行 id 不变。
- 第二版（写与运维：启停、restart、增删改）另立 spec；本版的口径是「只看不改」。
