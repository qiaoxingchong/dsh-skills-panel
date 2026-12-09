> 这是技能快照（镜像）部分的说明。仓库主体是技能库插件的源码，见 [README](../README.md)。

# 技能面板镜像（SkillManagement）

DSH 右侧栏「技能面板」当前内容的本地镜像，用一个 git 仓库管起来：
**每个技能的原始文件按来源仓库分目录归档**，再加上面板的中文标签、检查状态和来源登记（source / skillPath / commit / folderHash）。

面板里 61 个技能，来自 11 个来源仓库，全部在这里对应到 `skills/<owner>__<repo>/<slug>/`。

## 快速开始

```powershell
# 重新抓一遍面板内容（会整体重建 skills/、panel/、SKILLS.md）
pwsh -File scripts/sync-panel.ps1

# 顺手提交
pwsh -File scripts/sync-panel.ps1 -Commit
```

脚本默认从这两个目录取技能：`~/.agents/skills`、`~/.dsh/skills`（外加工作区里的同级目录，如果存在）。
加 `-StateUrl 'http://127.0.0.1:51254/dsh-skills-panel/state?workspace=E%3A%5CSkillManagement'` 会顺便把面板的整份状态抓成 `panel/panel-state.json`。

## 目录

| 路径 | 内容 |
| --- | --- |
| `skills/<owner>__<repo>/<slug>/` | 技能本体，原样拷贝（SKILL.md、scripts、references 等）；无登记来源的技能放 `skills/_local/` |
| `panel/inventory.json` | 每个技能一条：slug、中文名、说明、来源仓库、skillPath、commit、folderHash、更新时间、镜像路径、文件数 |
| `panel/sources.json` | 按来源仓库汇总：URL、技能数、涉及 commit、技能列表 |
| `panel/labels.json` | 面板的中文标签表（原样快照） |
| `panel/status.json` | 面板上次检查更新的结论（原样快照） |
| `panel/panel-state.json` | 面板宿主接口返回的完整状态（用 `-StateUrl` 时抓取） |
| `SKILLS.md` | 人读清单：按来源仓库分组的技能表 |
| `scripts/sync-panel.ps1` | 生成上面这一切的脚本 |

## 这个仓库是什么、不是什么

- **是**：面板现状的只读镜像 + 版本记录。想对比「上次升级前长什么样」、想 grep 全部技能、想给技能写中文注释，都在这做。
- **不是**：技能安装目录。改这里的文件不会影响 `~/.agents/skills`，也不会改变面板显示。
- 升级技能仍然在面板里点「检查更新 / 全部更新」（它会先备份到 `~/.dsh/skills-panel/backup/<时间戳>/`），更新完再跑一次脚本，就能在 git 里看到 diff。

## 来源

| 来源仓库 | 技能数 |
| --- | --- |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 38 |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | 14 |
| [tt-a1i/archify](https://github.com/tt-a1i/archify) | 1 |
| [citrolabs/ego-lite](https://github.com/citrolabs/ego-lite) | 1 |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 1 |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 1 |
| [blader/humanizer](https://github.com/blader/humanizer) | 1 |
| [kaankiziltug/logo-design-skill](https://github.com/kaankiziltug/logo-design-skill) | 1 |
| [humanlayer/skills](https://github.com/humanlayer/skills) | 1 |
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 1 |
| 本机（无登记来源） | 1（`image-to-pbr`） |

完整清单见 [SKILLS.md](SKILLS.md)。

## 注意

- 技能正文的版权和许可归各自上游仓库所有，每个技能目录保留原始文件（含 LICENSE 时一起带上）。这个仓库只是本机镜像，**不建议公开分发**。
- 面板状态里 61 条目前都是 `unread`（仓库没读到），说明上游比对还没跑过；`panel/status.json` 记录的是那一刻的结论，不是实时状态。
