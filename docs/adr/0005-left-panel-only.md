# 技能库只留左侧栏全局面板

用户先说「设置页和侧边栏页不要了」，我按「侧边栏」= 左侧栏理解，于是留了右栏页签；随后被纠正：「不要右侧栏页签，要左侧栏」。真正的意图是**只留左侧栏「全局面板」里的那张整页宽表**，设置页和右栏页签都不要。

## Considered Options

- **保留右栏页签（ADR 0004 的结论）**：聊天时随手能看，但页签只有 ~300px 宽，中文标题和两行描述挤在一列里；用户要的是整页宽表。
- **两个都留**：同一份数据挂两套 UI、两套样式、两份自检，而用户明确说不要页签。
- **只留左侧栏全局面板（选这条）**：唯一 UI 就是宽表，插件也不再依赖 dsh-better-sidebar。

## Consequences

- 注册只剩 `slots.inject('sidebar.panellist')`（同进同退注册 `main` 页面），`inject` 从 `['betterSidebar', 'slots']` 收到 `['slots']`；`package.json` 的 `dsh.client.inject` 去掉 `dsh-better-sidebar`。
- 删除 `Panel` 窄版、整块 `.dsp-*` 样式、`RefreshMark` 与窄版专用文案；其余保留宽表的 `HubPage`、`.dsh-*`、sticky 表头与卡片内滚动。
- 自检上报字段从 `tab` 改成 `entry`（宿主 `/hello` 与 `/client` 一并改名，`GET /client` 现在说明「那一行和页面注册成功」）。
- `scripts/client-smoke.mjs` 删除；`scripts/hub-smoke.mjs` 恢复成宽表自检，改成用假 `slots` 服务跑注册、从 `main` 取组件渲染。
- 设置页入口保持移除；ADR 0004（只留右栏页签）作废，ADR 0001（三入口）继续作废。

后记（2026-12）：这条「只留一个入口」仍然成立。该入口之后扩成两个 tab（技能 / MCP），见 [ADR 0007](0007-local-capabilities.md)。
