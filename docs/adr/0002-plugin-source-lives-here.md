# 技能库插件源码住在技能库仓库

`dsh-skills-panel`（DSH「技能库」插件）的源码原先在 `E:/DeepSeekWork/dsh-skills-panel`，与它管理的技能快照、ADR、术语表分在两个仓库。现在源码搬进 `E:/SkillManagement` 根目录，profile 改为 `"dsh-skills-panel": "link:E:/SkillManagement"`。

仓库因此成为**插件源码**仓库。搬进来时 `skills/`、`panel/`、`SKILLS.md` 还在仓库里（技能只读快照），但两个月内就被搬去 `E:\SkillManagement.snapshot`，见 [ADR 0003](0003-snapshot-out-of-plugin-repo.md)。

## Considered Options

- **继续留在 `E:/DeepSeekWork/dsh-skills-panel`**：那里是杂项工作区，插件和它的设计文档、术语表、技能清单一分开，改一个功能要跨仓库对照版本；评审时也看不出哪份代码对应哪个决定。
- **`pnpm pack` + 内网 registry 发布再安装**：多一道发布与版本号流程，插件还是 `private`，本地迭代只变慢没变好。
- **在 SkillManagement 里建 `plugin/` 子目录**：profile 得 link 到子目录，路径多一层；仓库根不再是包，`scripts/*.mjs` 的相对导入也要跟着改。
- **把技能真身也搬进仓库（目录联接方案）**：试过并放弃——那会让仓库同时是"插件源码"和"技能安装目录"，两件事的版本节奏完全无关，且删仓库就等于删技能。

## Consequences

- 改插件代码 = 在本仓库改，重启 DSH 生效；不需要 pack/publish。
- 旧仓库的 git 历史保留为分支 `plugin-source`（只有 1 个 commit `d0973c6`），不并入 `main` 的线性历史；旧目录 `E:/DeepSeekWork/dsh-skills-panel` 暂时留着当备份，确认没问题后可删。
- profile 的 `package.json` 与 `pnpm-lock.yaml` 里的 `link:` 已指向 `E:/SkillManagement`；之后再跑 `pnpm install` 会重建同一个链接。
- 插件 `package.json` 的 `files` 只列插件文件，将来真要发包也不会把 `skills/` 带进去。
- 仓库根的 `scripts/` 现在有两类脚本：插件自检（`smoke.mjs`、`client-smoke.mjs`）与技能快照（`sync-panel.ps1`），互不相干，README 里分开写。
- 技能目录的读取路径一个都没动：仍是 `~/.agents/skills`、`~/.dsh/skills` 和工作区下的同名目录。
