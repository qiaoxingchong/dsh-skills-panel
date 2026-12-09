# dsh-skills-panel 技能面板

按来源仓库列出本机技能，检查上游新版，并可一键更新。只有一个入口：**右侧栏页签**（右侧栏 `+` 选「技能库」）。

它只是 `betterSidebar.registerTab` 一次注册，不碰 DSH 本体：插件卸载，入口一起消失。设置页「技能库」和左侧栏「全局面板」曾经各有一份宽表，2026-12 按需求移除；宽表里的两个门搬到了页签底部，见 [ADR 0004](adr/0004-one-entry-right-tab.md)。

## 用起来

1. 打开右侧栏，点 `+` 选「技能库」；
2. 面板顶部 `62 个 · 0 个有新版 · 检查于 15:38` 就是工作台卡片那行副标题；
3. 每个分组是一行 `▸ owner/repo · 数量`，右侧 GitHub 图标直接打开来源仓库，点分组名展开技能列表；每条技能是两行：第一行 `技能名 + 中文标题 + 状态`，第二行是中文描述（来源是侧置标签表，SKILL.md 一个字都不改），悬停还能看到完整的中文提示；
4. 右上角圆形箭头 = 检查更新（GitHub API；免 token 每小时 60 次，带 token 5000 次）；底部的「GitHub 令牌」展开后可以就地填 token，见下；
5. 有新版时底部出现「全部更新」，直接覆盖本地技能目录——不再留旧版备份（要回退就去 GitHub 上拉那次 commit）；
6. 最底下一行两个门：**打开标签文件**（宿主用记事本打开 `~/.dsh/skills-panel/labels.json`，改完刷新面板即生效）和 **GitHub 令牌**（展开后就地填写，见下面「配置」）。

右侧栏页签可以在 **设置 → 侧边卡片** 里开/关（那页由 dsh-better-sidebar 提供）。

> 工作台的右栏被工作台自己接管了：切到右栏的「dsh 面板」这一列，才是 DSH 原生右侧栏（本插件的页签在这里）。

## 自检

- 宿主侧：`GET /dsh-skills-panel/state?workspace=<路径>` 返回面板数据（`&scope=all` 是给脚本用的宽扫，页签自己不带这个参数）；`POST /dsh-skills-panel/check` 联网检查（同一 workspace+scope 并发时只跑一个）；`POST /dsh-skills-panel/update` 更新；`POST /dsh-skills-panel/open`（body `{"target":"labels"}`）用记事本打开标签文件；`GET /dsh-skills-panel/info` 看 token 来源与剩余额度；`POST /dsh-skills-panel/token` 写/清除 GitHub 令牌。
- 客户端：页面加载后客户端会 `POST /dsh-skills-panel/hello` 一次，`GET /dsh-skills-panel/client` 能看到 `{ tab: true }` 就说明页签注册成功。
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
  - 只想翻译、不联网检查：`POST /dsh-skills-panel/translate`（同样要 `x-skills-panel: 1`）。
  - 手工改过的译名不会被覆盖：已有条目的 slug 不会出现在待翻列表里。
- 依赖 dsh-better-sidebar：页签走它的 `ctx.betterSidebar.registerTab`；没装这个插件就什么都不显示（控制台会有一行提示）。
