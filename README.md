# 技能库插件（dsh-skills-panel）

DSH 的「技能库」插件：把本机装着的能力技能按来源仓库列成一张表，看上游有没有新版，要更新就一键更新。

- **一个入口**：左侧栏「全局面板」→「技能库」。设置页与右侧栏页签两个入口已按需求移除，见 [ADR 0005](docs/adr/0005-left-panel-only.md)。
- **一张宽表**：技能名 + 中文标题与描述、来源仓库（GitHub 图标可点开）、状态、更新时间。表头固定，列表在卡片里滚动，页脚常驻。
- **筛技能**：搜索框按技能名、中文名、描述、来源仓库找；旁边「技能路径」下拉列出扫过的技能目录（`~/.agents/skills`、`~/.dsh/skills`、工作区的同名目录，各带条数），选哪个就只看那个目录里的技能；再按来源仓库和状态筛。筛窄了页脚会变成 `共 2/61 个`。
- **检查上游**：拿登记表里的目录 hash 和 GitHub 仓库 head 比对。免 token 每小时 60 次，带 token 5000 次，同一批扫描并发只跑一次。
- **一键更新**：按上游文件树重新拉一遍，直接覆盖本地技能目录；更新完那几行当场变成「最新」。
- **中文不改正文**：中文名与描述来自侧置的 `labels.json`，SKILL.md 一个字节都不动；没有标签的技能在检查时顺手补译，也可以点右上角 **补中文** 只翻这一项（不查 GitHub、不花额度，一次 25 条）。
- **令牌就地填**：页面里填 GitHub 令牌即可，文件优先于环境变量、保存立即生效；额度不足或被 GitHub 拒绝会直接写在状态行。
- **MCP 只读盘点**：页面第二个 tab 按「要不要你管」排出每台 MCP 服务器（失败 / 等凭据 / 重连中 / 已连接 / 已停用）。数据来自宿主**工具表**里的 `mcp__服务器__工具` 名字，谁挂的服务器都算；管理器补状态细节。已连接的直接列出工具，没连上的才用「展开工具」探一次。不写配置、不启停、不重启。
- **页脚的「打开标签文件」**：用记事本打开 `labels.json`，改完刷新面板就能看到。

## 安装

**DSH 桌面版**：应用里的 **插件 → 添加插件**，填 `github:qiaoxingchong/dsh-skills-panel`。公开仓库，不需要任何凭据。装完**完全退出 DSH 再打开**，在 **插件 → 已安装** 里确认已启用。

**自己跑的 DSH Web / 别的 profile**（`dsh plugin` 只是把参数转给 profile 里的 pnpm，git 规格它也认）：

```powershell
dsh plugin --profile web add github:qiaoxingchong/dsh-skills-panel
# 钉死某一版：github:qiaoxingchong/dsh-skills-panel#v0.2.7
# 桌面版的 desktop profile 由应用管理，别用命令装，走上面的插件页
```

这个规格装的是仓库当前 HEAD 的整包（含 docs），实测 `pnpm add github:...` 12 秒装好 `@qiaoxingchong/dsh-skills-panel@0.2.7`。

**npm 包**（`@qiaoxingchong/dsh-skills-panel`）还没发布：要先有 npm 账号。发布之后 `插件 → 添加插件` 也可以直接填包名，命令是 `dsh plugin --profile web add @qiaoxingchong/dsh-skills-panel`。

**装 Release 里的 tgz（离线/内网也行）**

每次发版挂两个资产：带版本号的（钉版本用）和不带版本号的（跟着 latest 走），两个都能匿名下载。

```powershell
dsh plugin --profile web add https://github.com/qiaoxingchong/dsh-skills-panel/releases/latest/download/dsh-skills-panel.tgz
```

**从源码开发**

```powershell
git clone https://github.com/qiaoxingchong/dsh-skills-panel.git
```

```jsonc
// ~/.dsh/profiles/desktop/package.json：link: 指向你 clone 下来的目录
"@qiaoxingchong/dsh-skills-panel": "link:/path/to/dsh-skills-panel"
```

改完 `index.js` / `client.js`，重启 DSH 即生效（客户端 bundle 不会热更）。

**升级 / 卸载**

```powershell
dsh plugin --profile web add github:qiaoxingchong/dsh-skills-panel   # 升级 = 再 add 一次
dsh plugin --profile web remove @qiaoxingchong/dsh-skills-panel      # 卸载
```

装完重启 DSH：宿主启动时会 reconcile，把带 `dsh.bundle` 的依赖自动写进 `dsh.profile.bundles`，不用手改清单。装的是哪一版，看 `GET /dsh-skills-panel/info` 返回的 `version`。

## 发布新版本

```powershell
# 1) 改 package.json 的 version（0.2.7 → X.Y.Z），顺手在 CHANGELOG.md 记一笔
# 2) 发布到 npm（需要先 npm login；scoped 公开包靠 package.json 的 publishConfig.access=public）
npm pack --dry-run         # 先看会打包哪些文件
npm publish

# 3) 同步 GitHub：提交、标签、推送
git add -A; git commit -m "chore: 版本 X.Y.Z"; git push
git tag vX.Y.Z; git push origin vX.Y.Z

# 4) 建 Release 并挂 tgz 资产（npm 装不了时的备用渠道）
npm pack --pack-destination ..\SkillManagement-dist
gh release create vX.Y.Z ..\SkillManagement-dist\dsh-skills-panel-X.Y.Z.tgz --title vX.Y.Z --notes "改了什么"

# 5) 再传一份不带版本号的，让 latest/download/dsh-skills-panel.tgz 始终可用
Copy-Item ..\SkillManagement-dist\dsh-skills-panel-X.Y.Z.tgz ..\SkillManagement-dist\dsh-skills-panel.tgz -Force
gh release upload vX.Y.Z ..\SkillManagement-dist\dsh-skills-panel.tgz --clobber
```

## 目录

| 路径 | 内容 |
| --- | --- |
| [index.js](index.js) | 宿主侧：扫描技能目录（`~/.agents/skills`、`~/.dsh/skills`、工作区同名目录）、读 `.skill-lock.json`、GitHub 检查更新、更新技能、HTTP 接口 |
| [client.js](client.js) | 客户端：左侧栏全局面板的宽表（`HubPage` + 全部 CSS / 中文文案），表头 sticky、卡片自己滚，页脚是「打开标签文件」和「GitHub 令牌」 |
| [package.json](package.json) · [cordis.patch.yml](cordis.patch.yml) | 插件清单：bundle patch、client 注入、exports |
| `locale/` | 插件名与描述的 i18n |
| [scripts/smoke.mjs](scripts/smoke.mjs) · [scripts/hub-smoke.mjs](scripts/hub-smoke.mjs) | 离线自检：宿主接口 / 宽表页面（列数、技能路径下拉、空态、令牌展开态、旧宿主），[state.sample.json](scripts/state.sample.json) 是照 `/state` 真实形状做的状态种子 |
| [scripts/changelog-guard.mjs](scripts/changelog-guard.mjs) | CI 守卫：`feat:` / `fix:` 提交必须同时改 [CHANGELOG.md](CHANGELOG.md) |
| [CODING_STANDARDS.md](CODING_STANDARDS.md) | 判断类规范，`/code-review` 的 Standards 轴按它判；机械类的已经写成 `npm run check` 与 CI |
| `docs/` | [插件使用与配置说明](docs/plugin-readme.md)、`docs/adr/` |

本仓库只放插件代码。技能快照不随这里分发：它是本机另一份独立的 git 仓库，用来对比升级前后的差异，见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)。

## 开发

```powershell
npm run check                  # 两个文件的语法 + 客户端自检，提交前跑这个
node scripts/smoke.mjs         # 宿主侧：用假 ctx 挂上插件，打一遍 /dsh-skills-panel/* 接口
node scripts/smoke.mjs info    # 宿主侧：只看 token 来源与 GitHub 剩余额度
node scripts/hub-smoke.mjs     # 客户端：假 React 渲染宽表页面，走一遍树
node scripts/changelog-guard.mjs "HEAD~1..HEAD"   # CHANGELOG 守卫，CI 里也跑
```

都是离线自检，不联网、不碰真实技能目录。

## 入口

只注册一个：

| 入口 | 注册方式 | 组件 |
| --- | --- | --- |
| 左侧栏「全局面板」 | `slots.inject('sidebar.panellist')` + `main` | `HubPage`（宽表） |

设置页「技能库」和右侧栏页签曾经各有一个入口，2026-12 按需求移除，见 [ADR 0005](docs/adr/0005-left-panel-only.md)（作废 [ADR 0004](docs/adr/0004-one-entry-right-tab.md) 与 [ADR 0001](docs/adr/0001-skills-hub-three-entries.md)）。剩下一处只是 slot 注册，不依赖 dsh-better-sidebar。

## 宿主接口

| 接口 | 作用 |
| --- | --- |
| `GET /dsh-skills-panel/state?workspace=<路径>[&scope=all]` | 面板数据（技能清单 + 中文标签 + 上次检查结论） |
| `POST /dsh-skills-panel/check` | 联网检查上游新版（同一 workspace+scope 并发只跑一次） |
| `POST /dsh-skills-panel/update` | 更新技能（直接覆盖本地目录，不留旧版备份） |
| `POST /dsh-skills-panel/translate` | 只补中文标签，不查 GitHub（面板右上角「补中文」用的就是它） |
| `GET /dsh-skills-panel/mcp` | MCP 服务器与其运行时状态（只读，来自宿主 `mcpManager`） |
| `GET /dsh-skills-panel/mcp/probe?name=<名字>` | 临时连一次，返回 serverInfo 与工具名（60 秒缓存、15 秒超时） |
| `POST /dsh-skills-panel/open` | 用记事本打开标签文件 `labels.json` |
| `GET /dsh-skills-panel/info` | GitHub token 来源与剩余额度（不回显 token） |
| `POST /dsh-skills-panel/token` | 写 / 清除 `~/.dsh/skills-panel/token`（空串 = 清除），返回新的来源与额度 |
| `POST /dsh-skills-panel/hello` · `GET .../client` | 客户端注册自检 |

写接口要求 `x-skills-panel: 1` 请求头。

## 配置

见 [docs/plugin-readme.md](docs/plugin-readme.md)：GitHub 额度与 token 放法、中文标签表、自动补译。

## 相关仓库

| 仓库 / 渠道 | 作用 |
| --- | --- |
| GitHub（**主仓库**） | 源码、提交历史、Issue、CI（`.github/workflows/ci.yml`） |
| npm `@qiaoxingchong/dsh-skills-panel` | 正式分发渠道，`插件 → 添加插件` 装的就是它 |
| GitHub Releases | 备用渠道：每次发版挂 tgz 资产，npm 装不了时用它 |
| 本仓库 `plugin-source` | 本机旧仓库那一份历史，只有 1 个 commit |
| 技能快照（本机另一份独立 git 仓库，未发布） | 面板里 61 个技能的只读快照 + 面板数据快照，由那边的 `scripts/sync-panel.ps1` 生成 |

## 历史

插件源码原先在本机的旧仓库里（独立 git 仓库，历史上只有 1 个 commit），2026-12 搬进本仓库，历史保存在分支 `plugin-source`。原因与取舍见 [ADR 0002](docs/adr/0002-plugin-source-lives-here.md)。

技能快照原先也放在本仓库（`skills/`，43 MB / 2700+ 文件），同月搬去独立仓库，理由见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)。2026-12 仓库转公开时重写了历史，把 `skills/`、`panel/`、`SKILLS.md` 从所有提交里删干净，所以这份仓库（包括它的历史）不会再带任何第三方技能副本。

## 注意

- 技能正文的版权与许可归各自上游仓库，本仓库不再存放技能文件。
- 本仓库不建议公开分发（插件本身是 `private`）。
