# 技能快照搬出插件仓库

本仓库只管插件源码。`skills/`（61 个技能的只读快照，43 MB / 2700+ 文件）、`panel/`（面板数据快照）、`SKILLS.md`（人读清单）和 `scripts/sync-panel.ps1` 一起搬到 `E:\SkillManagement.snapshot`，那里是独立的 git 仓库。

搬完之后本仓库根目录只剩：`index.js`、`client.js`、`package.json`、`cordis.patch.yml`、`icon.svg`、`locale/`、插件自检脚本、`docs/`、`README.md`、`GLOSSARY.md`、`AGENTS.md`。

## Considered Options

- **快照继续留在本仓库**：插件代码和 2700 个技能文件共享一个 `git status` / `grep` / code review；改插件时 `git log` 被"镜像刷新"淹没，评审 diff 里全是别人的技能正文。这是搬走的直接原因。
- **快照留在本仓库的子目录，加 `.gitignore`**：那它就只是个未纳管的垃圾目录，失去"对比历史版本"这个当初建快照的理由。
- **删掉快照，需要时现跑脚本**：`sync-panel.ps1` 本来就能重建，但"上次升级前长什么样"要靠 git 才有意义；不纳管就等于放弃历史对比。
- **快照独立成仓库（选这条）**：两边各自 `git log` 干净，插件仓库的体积从 43 MB+ 降回几百 KB；快照脚本按自己所在位置推工作区根，搬过去不用改逻辑。

## Consequences

- 重跑 `scripts/sync-panel.ps1` 要在 `E:\SkillManagement.snapshot` 里跑（它按脚本位置推根目录），`-Commit` 也只提交那个仓库。
- 搬家当时本仓库历史里还留着旧快照（`git show <搬迁前的 commit>:skills/...` 能翻）。2026-12 仓库转公开时重写历史，`skills/`、`panel/`、`SKILLS.md` 已从所有提交中删除，这条路径不再有效；要翻历史得去快照仓库。
- 面板和 DSH 都不受影响：宿主读的是 `~/.agents/skills`、`~/.dsh/skills` 和工作区同名目录，跟仓库无关。
- 两个仓库交付节奏不同：插件改动随代码评审走，快照刷新是"想起来就同步一次"。
