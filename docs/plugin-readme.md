# 技能库（@qiaoxingchong/dsh-skills-panel）

按来源仓库列出本机技能，检查上游新版，并可一键更新。只有一个入口：左侧栏「**全局面板**」里的「技能库」，打开是整页宽表。

它只是 `slots.inject('sidebar.panellist')` + `main` 一次注册，不碰 DSH 本体：插件卸载，那一行和它打开的页面一起消失。设置页「技能库」与右侧栏页签曾经也各有一个入口，2026-12 按需求移除，见 [ADR 0005](adr/0005-left-panel-only.md)。

## 用起来

1. 左侧栏点「全局面板」，选「技能库」（常用可以固定在左侧栏上），整页打开宽表；
2. 顶部是标题和一行副标题，右上角三个按钮：**检查更新**（GitHub API；免 token 每小时 60 次，带 token 5000 次）、**补中文**（只翻缺标签的技能，用默认模型，一次 25 条，不碰 GitHub 额度）和 **GitHub 令牌**；
3. 下面一行是搜索框、技能路径下拉、来源仓库筛选、状态筛选，右侧 `共 61 个 · 0 个有新版 · 检查于 15:38`（筛窄了会变成 `共 2/61 个`）。搜索框找技能名 / 中文名 / 描述 / 来源仓库；「技能路径」下拉列出宿主扫过的技能目录（`~/.agents/skills`、`~/.dsh/skills`、各工作区的同名目录，选项后面跟该目录里的条数），选一个就只列那个目录里的技能，选「全部路径」回到全部；目录本身是空的时候表里说「这个目录里没有技能」，只是被别的条件筛掉则说「没有匹配的技能」；
4. 切到 **MCP** tab：左边列出这台机器上的 MCP 服务器（按「要不要你管」排序，停用的压暗），右边是选中那台的详情——状态、工具数、连接时间、来源（配置登记 / 运行时注册）；已连接的服务器**直接列出工具**（来自宿主的工具表，不需要点任何东西）；没连上的才有「展开工具」，点它临时连一次（60 秒缓存、15 秒超时、一次最多 512 个），上面有过滤框。这一面**只读**：不写配置、不启停、不重启、不调用工具；
5. 技能 tab 的表格五列：技能（含中文标题与两行中文描述，来源是侧置标签表，SKILL.md 一个字都不改）、中文名、来源仓库（GitHub 图标直接打开仓库）、状态、更新时间；表头 sticky，卡片自己滚，页脚常驻；
5. 有新版的行末尾是「更新」；全部更新走底部那条确认后直接覆盖本地技能目录——不再留旧版备份（要回退就去 GitHub 上拉那次 commit）；
6. 最底下一行两个门：**打开标签文件**（宿主用记事本打开 `~/.dsh/skills-panel/labels.json`，改完刷新面板即生效）和 **GitHub 令牌**（展开后就地填写，见下面「配置」）。

那一行归 DSH 自己的「全局面板」列表管：固定 / 取消固定 / 排序都在宿主的菜单里，本插件只提供行和页面。

## 自检

- 宿主侧：`GET /dsh-skills-panel/state?workspace=<路径>` 返回面板数据（`&scope=all` 连所有已注册工作区一起扫，宽表页用的就是这个）；`POST /dsh-skills-panel/check` 联网检查（同一 workspace+scope 并发时只跑一个）；`POST /dsh-skills-panel/update` 更新；`POST /dsh-skills-panel/translate` 只补中文标签（不查 GitHub）；`POST /dsh-skills-panel/open`（body `{"target":"labels"}`）用记事本打开标签文件；`GET /dsh-skills-panel/info` 看 token 来源与剩余额度；`POST /dsh-skills-panel/token` 写/清除 GitHub 令牌。
- 客户端：页面加载后客户端会 `POST /dsh-skills-panel/hello` 一次，`GET /dsh-skills-panel/client` 能看到 `{ entry: true }` 就说明那一行和页面注册成功。
- 写接口要求 `x-skills-panel: 1` 请求头（挡掉普通网页的跨站表单/简单请求），所以只能用本插件页面或带该头的脚本调用。

## 数据从哪来

- 技能目录：`~/.agents/skills`、`~/.dsh/skills`、`<工作区>/.dsh/skills`、`<工作区>/.agents/skills`
- 来源仓库：`~/.agents/.skill-lock.json`（skill 安装器写的登记表，含 `source`、`skillPath`、`skillFolderHash`、`commit`）
- 检查结果：`~/.dsh/skills-panel/status.json`（刷新页面后仍显示上次结论）

## 能做什么 / 不能做什么

- 检查：拿仓库 head 的递归文件树，比对登记表里的目录 hash；没有 hash 时退化为比对 commit。
- 更新：按文件树把该目录下的文件从 GitHub 重新拉一遍，覆盖本地目录，并回写登记表（`commit` / `skillFolderHash` / `updatedAt`）。更新完成的那几行当场变成「最新」（写入的就是刚比对过的上游 head），不必再点一次检查；下次检查会再和 GitHub 核对一遍，上游真动了会重新标成「有新版」。
- 不做：本地改动检测、非 GitHub 来源、超过 2000 个文件的技能（会在面板里说明跳过原因）。
- 没有登记来源的技能归到「本机」，只能看不能更新。

## 配置

- **GitHub 令牌与额度**：检查更新走 GitHub API，免登录每小时 60 次（一个仓库 2 次请求，11 个仓库就 22 次，点两下就用完了）。带 token 是每小时 5000 次。
  - **最快的方式**：「技能库」页右上角点「GitHub 令牌」，浮层里就有「在 GitHub 生成一个」链接（classic token，public_repo 已预勾；旁边还有 fine-grained 入口），生成完粘回去保存。它写到 `~/.dsh/skills-panel/token`（只取第一行），插件每次请求都重新读，**立即生效、不用重启**。同一处会显示当前用的是哪一路、还剩多少次，token 无效（401）会直接写在状态行里。
  - 读取顺序：`~/.dsh/skills-panel/token` → `GITHUB_TOKEN` → `GH_TOKEN`。**文件优先**：环境变量是 DSH 启动那一刻的快照，改完得重启；面板里填的随时能改、能清。
  - 需要的最小权限：public 仓库只读就够（classic token 勾 `public_repo`，fine-grained 选 Public repositories → Contents: Read）。
  - 文件权限自动收紧到当前用户（`icacls /inheritance:r /grant:r <用户>:F`）；想换 token 覆盖文件即可，「清除」会删掉文件、回落到环境变量。
  - 如果浮层里出现「这个字段要新宿主…」，说明宿主进程还是旧版（只重开面板/刷新页面不够，插件宿主只在启动时加载一次）：完全退出 DSH 再启动。`GET /dsh-skills-panel/info` 现在会带 `version` 与 `features`，面板靠它判断。
  - 接口：`POST /dsh-skills-panel/token`，body `{ "token": "ghp_…" }`（空串 = 清除），要 `x-skills-panel: 1`，返回 `{ ok, cleared, tokenSource, envToken, hasTokenFile, rate }`；`GET /dsh-skills-panel/info` 返回同样的状态。两处都**不会回显 token 本身**。
- **中文悬停提示（不改技能本体）**：读 `~/.dsh/skills-panel/labels.json`，结构是
  `{ "labels": { "<slug>": { "name": "中文名", "description": "中文说明" } } }`（值也可以直接写一个中文字符串）。
  - 只影响面板的悬停文本，SKILL.md / frontmatter 一个字节都不动，所以上游更新、`npx skills add` 重装都不会把它冲掉；反过来重装也不影响标签。
  - 加新技能后往这个文件里补一条即可，宿主每次读状态都会重新读文件（5 秒缓存），点面板刷新就能看到。
  - 没有条目时：frontmatter 的 description 本身是中文就用它，否则回落到英文说明。
  - 译名不合口味直接改文件；`name` 可以留空，只写 `description`。
- **新技能自动补中文**：点面板右上角的检查（`POST /dsh-skills-panel/check`）时，宿主会先找出「没有中文标签、frontmatter 描述也不是中文」的技能，用**当前 profile 的默认模型**翻一批（每次最多 25 个），写回 `labels.json`，面板底部会提示「已自动补 N 条中文标签」。
  - 模型来自 `agentDefaultModel.currentSelection()`（本机是 `dsh-opencode-go/deepseek-v4.1-flash`），走宿主 `llm` 服务，不额外配 key；只翻缺的那几条，翻过的不会重复花钱。
  - 翻译失败不影响检查结果：状态照常更新，提示里会写「自动翻译失败：原因」，下次再点继续。
  - 只想翻译、不联网检查：点右上角 **补中文**，或者 `POST /dsh-skills-panel/translate`（同样要 `x-skills-panel: 1`）。
  - 手工改过的译名不会被覆盖：已有条目的 slug 不会出现在待翻列表里。
- 不依赖任何第三方插件：入口是本插件自己注册的 slot（`sidebar.panellist` + `main`）；宿主没提供 slots 服务时控制台会有一行提示，其余接口照常工作。
