# 技能库有三个入口，都只是 slot 注册

> 2026-12 作废：设置页与右栏页签已移除，只留左侧栏全局面板，见 [ADR 0004](0004-one-entry-right-tab.md)（已作废）与 [ADR 0005](0005-left-panel-only.md)。下面保留当时的记录。

技能库要在三个位置出现：右栏页签（已有）、设置页、左侧栏全局面板。三者读同一份 `/dsh-skills-panel/*` 数据，都通过在 `dsh-skills-panel` 插件里注册 slot 实现（`settings.section` + `settings.section.icon`、`main` + `sidebar.panellist`、`betterSidebar.registerTab`），不改 DSH 本体——拔掉插件，三个入口一起消失。

## Considered Options

- **做一个配套小插件，只负责新入口**：一开始选的是这条，理由是「上游是打包后的 dist，fork 要合并 minified 代码」。查下去发现前提不成立：profile 里 `dsh-skills-panel` 是 `link:E:/DeepSeekWork/dsh-skills-panel`，指向手写的 module-loader JS（没有构建步骤），所以不存在上游覆盖，组件也能直接复用。配套插件反而要重写一套宽表 UI。
- **直接改 profile 里已安装的那份**：同一个目录，但源码没有版本控制，改坏了没有退路。

## Consequences

- 插件源码在 `E:/DeepSeekWork/dsh-skills-panel`，自己一个 git 仓库；DSH 通过 `link:` 加载它，改完重启即生效。
  - 2026-12 更新：源码已搬进本仓库根目录，`link:` 改为 `E:/SkillManagement`，见 [ADR 0002](0002-plugin-source-lives-here.md)。
- 宽表页用 `scope=all` 扫描「用户级 + 所有已注册工作区」的技能；右栏窄版仍只看当前工作区。
- 检查更新在宿主侧单飞：同一 (workspace, scope) 的并发请求共享一次 GitHub 检查，三处入口不会互相烧额度。
- 三个入口的 UI 共用同一个 `HubPage` 组件和同一套 CSS，只有布局宽度不同。
