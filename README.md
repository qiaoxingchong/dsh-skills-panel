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
| [index.js](index.js) | 宿主侧：扫描技能目录（`~/.agents/skills`、`~/.dsh/skills`、工作区同名目录）、读 `.skill-lock.json`、GitHub 检查更新、更新前备份、HTTP 接口 |
| [client.js](client.js) | 客户端：三个入口的 UI（`HubPage` 宽表 + `Panel` 窄版 + 全部 CSS / 中文文案） |
| [package.json](package.json) · [cordis.patch.yml](cordis.patch.yml) | 插件清单：bundle patch、client 注入、exports |
| `locale/` | 插件名与描述的 i18n |
| [scripts/smoke.mjs](scripts/smoke.mjs) · [scripts/client-smoke.mjs](scripts/client-smoke.mjs) · [scripts/hub-smoke.mjs](scripts/hub-smoke.mjs) | 离线自检：宿主接口 / 右栏窄版 / 设置页宽表（含 GitHub 令牌那一块），[state.sample.json](scripts/state.sample.json) 是状态种子 |
| `docs/` | [插件使用与配置说明](docs/plugin-readme.md)、`docs/adr/` |

技能快照**不在**本仓库：在 `E:\SkillManagement.snapshot`（独立 git 仓库，见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)）。

## 开发

```powershell
node scripts/smoke.mjs         # 宿主侧：用假 ctx 挂上插件，打一遍 /dsh-skills-panel/* 接口
node scripts/smoke.mjs info    # 宿主侧：只看 token 来源与 GitHub 剩余额度
node scripts/client-smoke.mjs  # 客户端：假 React 渲染右栏窄版，走一遍树
node scripts/hub-smoke.mjs     # 客户端：假 React 渲染设置页宽表（含「GitHub 令牌」展开态）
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
| `GET /dsh-skills-panel/info` | GitHub token 来源与剩余额度（不回显 token） |
| `POST /dsh-skills-panel/token` | 写 / 清除 `~/.dsh/skills-panel/token`（空串 = 清除），返回新的来源与额度 |
| `POST /dsh-skills-panel/hello` · `GET .../client` | 客户端注册自检 |

写接口要求 `x-skills-panel: 1` 请求头。

## 配置

见 [docs/plugin-readme.md](docs/plugin-readme.md)：GitHub 额度与 token 放法、中文标签表、自动补译。

## 相关仓库

| 仓库 | 作用 |
| --- | --- |
| `E:\SkillManagement`（本仓库） | 插件源码；DSH 用 `link:` 加载 |
| `E:\SkillManagement.snapshot` | 面板里 61 个技能的只读快照 + 面板数据快照，由其中的 `scripts/sync-panel.ps1` 生成 |

## 历史

插件源码原先在 `E:/DeepSeekWork/dsh-skills-panel`（独立 git 仓库，历史上只有 1 个 commit），2026-12 搬进本仓库，历史保存在分支 `plugin-source`。原因与取舍见 [ADR 0002](docs/adr/0002-plugin-source-lives-here.md)。

技能快照原先也放在本仓库（`skills/`，43 MB / 2700+ 文件），同月搬去独立仓库，理由见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)；旧快照仍留在本仓库历史里，随时可以翻。

## 注意

- 技能正文的版权与许可归各自上游仓库，本仓库不再存放技能文件。
- 本仓库不建议公开分发（插件本身是 `private`）。
