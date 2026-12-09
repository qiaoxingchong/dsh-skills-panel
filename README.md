# 技能库插件主仓库（dsh-skills-panel）

DSH「技能库」插件的源码仓库。只有一个入口：左侧栏「全局面板」（设置页与右侧栏页签已按需求移除，见 [ADR 0005](docs/adr/0005-left-panel-only.md)）。

## 安装

前置：DSH 桌面端（自带 `dsh` 命令；`dsh plugin` 只是把参数转给 profile 目录里的 pnpm，所以 pnpm 认的规格它都认）。下面写的是 `desktop` profile，装到别的 profile 就换成那个名字。

**别的机器 —— 装 Release 里的 tgz**

每次发版都上传两个资产：带版本号的 `dsh-skills-panel-X.Y.Z.tgz`（钉版本用）和不带版本号的 `dsh-skills-panel.tgz`（跟着 latest 走）。

```powershell
# 永远装最新一版
dsh --profile desktop plugin add https://github.com/qiaoxingchong/dsh-skills-panel/releases/latest/download/dsh-skills-panel.tgz

# 钉死某一版
dsh --profile desktop plugin add https://github.com/qiaoxingchong/dsh-skills-panel/releases/download/v0.2.7/dsh-skills-panel-0.2.7.tgz
```

仓库目前是私有，匿名拉不动。要么把仓库设成公开，要么用 gh 先把包下下来再本地装：

```powershell
gh release download v0.2.7 -R qiaoxingchong/dsh-skills-panel -p 'dsh-skills-panel-0.2.7.tgz' -D "$env:TEMP\dsh-skills-panel"
dsh --profile desktop plugin add "$env:TEMP\dsh-skills-panel\dsh-skills-panel-0.2.7.tgz"
```

**本机开发 —— 直接指向源码目录**

```jsonc
// ~/.dsh/profiles/desktop/package.json
"dsh-skills-panel": "link:E:/SkillManagement"
```

改完 `index.js` / `client.js`，重启 DSH 即生效（客户端 bundle 不会热更）。

**升级 / 卸载**

```powershell
dsh --profile desktop plugin add <新版本 tgz 或 URL>   # 升级 = 再 add 一次
dsh --profile desktop plugin remove dsh-skills-panel   # 卸载
```

装完重启 DSH：宿主启动时会 reconcile，把带 `dsh.bundle` 的依赖自动写进 `dsh.profile.bundles`，不用手改清单。装的是哪一版，看 `GET /dsh-skills-panel/info` 返回的 `version`。

## 发布新版本

```powershell
# 1) 改 package.json 的 version（占位：0.2.7 → 0.2.8）
npm pack --pack-destination ..\SkillManagement-dist     # 2) 产出 dsh-skills-panel-X.Y.Z.tgz
git add -A; git commit -m "chore: 版本 X.Y.Z"; git push  # 3) 提交
git tag vX.Y.Z; git push origin vX.Y.Z                   # 4) 打标签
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
| [scripts/smoke.mjs](scripts/smoke.mjs) · [scripts/hub-smoke.mjs](scripts/hub-smoke.mjs) | 离线自检：宿主接口 / 宽表页面（列表、令牌展开态、旧宿主），[state.sample.json](scripts/state.sample.json) 是状态种子 |
| `docs/` | [插件使用与配置说明](docs/plugin-readme.md)、`docs/adr/` |

技能快照**不在**本仓库：在 `E:\SkillManagement.snapshot`（独立 git 仓库，见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)）。

## 开发

```powershell
node scripts/smoke.mjs         # 宿主侧：用假 ctx 挂上插件，打一遍 /dsh-skills-panel/* 接口
node scripts/smoke.mjs info    # 宿主侧：只看 token 来源与 GitHub 剩余额度
node scripts/hub-smoke.mjs     # 客户端：假 React 渲染宽表页面，走一遍树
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
| `POST /dsh-skills-panel/open` | 用记事本打开标签文件 `labels.json` |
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
| [qiaoxingchong/dsh-skills-panel](https://github.com/qiaoxingchong/dsh-skills-panel)（私有） | 本仓库的远端：`main` 是插件代码，`plugin-source` 是旧仓库历史 |
| `E:\SkillManagement.snapshot` | 面板里 61 个技能的只读快照 + 面板数据快照，由其中的 `scripts/sync-panel.ps1` 生成 |

## 历史

插件源码原先在 `E:/DeepSeekWork/dsh-skills-panel`（独立 git 仓库，历史上只有 1 个 commit），2026-12 搬进本仓库，历史保存在分支 `plugin-source`。原因与取舍见 [ADR 0002](docs/adr/0002-plugin-source-lives-here.md)。

技能快照原先也放在本仓库（`skills/`，43 MB / 2700+ 文件），同月搬去独立仓库，理由见 [ADR 0003](docs/adr/0003-snapshot-out-of-plugin-repo.md)；旧快照仍留在本仓库历史里，随时可以翻。

## 注意

- 技能正文的版权与许可归各自上游仓库，本仓库不再存放技能文件。
- 本仓库不建议公开分发（插件本身是 `private`）。
