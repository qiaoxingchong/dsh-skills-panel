# 技能库插件主仓库（dsh-skills-panel）

DSH「技能库」插件的源码仓库。右侧栏页签、设置页「技能库」、左侧栏全局面板三个入口都在这份代码里。

DSH 通过 profile 的 `link:` 直接加载本目录，不需要发布 npm 包：

```jsonc
// ~/.dsh/profiles/desktop/package.json
"dsh-skills-panel": "link:E:/SkillManagement"
```

改完 `index.js` / `client.js`，重启 DSH 即生效（客户端 bundle 不会热更）。

## 目录

| 路径 | 内容 |
| --- | --- |
| [index.js](index.js) | 宿主侧：扫描技能目录、读 `.skill-lock.json`、GitHub 检查更新、更新前备份、HTTP 接口 |
| [client.js](client.js) | 客户端：三个入口的 UI（`HubPage` 宽表 + `Panel` 窄版 + 全部 CSS / 中文文案） |
| [package.json](package.json) · [cordis.patch.yml](cordis.patch.yml) | 插件清单：bundle patch、client 注入、exports |
| `locale/` | 插件名与描述的 i18n |
| `scripts/` | 自检：[smoke.mjs](scripts/smoke.mjs) 宿主侧、[client-smoke.mjs](scripts/client-smoke.mjs) 客户端；[sync-panel.ps1](scripts/sync-panel.ps1) 技能快照 |
| `docs/` | [插件使用与配置说明](docs/plugin-readme.md)、[技能快照说明](docs/mirror.md)、`docs/adr/` |
| `skills/` · `panel/` · `SKILLS.md` | 辅助：本机技能的只读快照（不是安装目录，删了能重建） |

## 开发

```powershell
node scripts/smoke.mjs         # 宿主侧：用假 ctx 挂上插件，打一遍 /dsh-skills-panel/* 接口
node scripts/client-smoke.mjs  # 客户端：假 React 渲染面板，走一遍树
```

两个都是离线自检，不联网、不碰真实技能目录。

## 三个入口

| 入口 | 注册方式 | 组件 |
| --- | --- | --- |
| 右栏页签 | `ctx.betterSidebar.registerTab`（依赖 dsh-better-sidebar） | `Panel`（窄版） |
| 设置 → 技能库 | `slots.inject('settings.section')` + `settings.section.icon` | `HubPage` |
| 左侧栏全局面板 | `slots.inject('sidebar.panellist')` + `main` | `HubPage` |

三处读同一份 `/dsh-skills-panel/*` 数据，见 [ADR 0001](docs/adr/0001-skills-hub-three-entries.md)。

## 宿主接口

| 接口 | 作用 |
| --- | --- |
| `GET /dsh-skills-panel/state?workspace=<路径>[&scope=all]` | 面板数据（技能清单 + 中文标签 + 上次检查结论） |
| `POST /dsh-skills-panel/check` | 联网检查上游新版（同一 workspace+scope 并发只跑一次） |
| `POST /dsh-skills-panel/update` | 更新技能（先备份到 `~/.dsh/skills-panel/backup/<时间戳>/`） |
| `POST /dsh-skills-panel/open` | 打开备份目录 / 标签文件 |
| `GET /dsh-skills-panel/info` | GitHub token 来源与剩余额度 |
| `POST /dsh-skills-panel/hello` · `GET .../client` | 客户端注册自检 |

写接口要求 `x-skills-panel: 1` 请求头。技能目录（宿主读的那几个）保持不变：`~/.agents/skills`、`~/.dsh/skills`，以及各工作区下的同名目录。

## 配置

见 [docs/plugin-readme.md](docs/plugin-readme.md)：GitHub 额度与 token 放法、中文标签表、自动补译。

## 仓库里的技能快照

`skills/` 那 61 个技能是面板现状的只读快照，由 `scripts/sync-panel.ps1` 从本机安装目录重建，用于 grep 全部技能、对比历史版本。它不是安装目录：

- 改快照不影响面板显示；
- 面板点「更新」写的是 `~/.agents/skills`，不会自动更新快照，要手动重跑脚本。

细节见 [docs/mirror.md](docs/mirror.md)。

## 历史

插件源码原先在 `E:/DeepSeekWork/dsh-skills-panel`（独立 git 仓库，历史上只有 1 个 commit），2026-12 搬进本仓库，历史保存在分支 `plugin-source`。原因与取舍见 [ADR 0002](docs/adr/0002-plugin-source-lives-here.md)。

## 注意

- 技能正文的版权与许可归各自上游仓库，快照里保留原始文件；本仓库不建议公开分发。
- `skills/` 有 2700+ 文件，grep 时用 `-- skills/` 限定范围，别让插件代码的搜索结果被淹没。
