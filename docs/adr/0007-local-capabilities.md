# 一个入口，两个 tab：技能 + MCP（只读）

2026-12。现有面板只有一个入口、一张技能的宽表。要加 MCP 管理时，最省事的做法是再开一个插件、再挂一个左侧栏行；但 ADR 0005 定的是「只留左侧栏一个入口」，而且用户要的东西很窄：**看清哪台 MCP 没连上、连上的暴露了什么工具**，不是再造一个增删改表单（市场里 `dsh-mcp-manager-plus` 等至少 6 个已经做全）。

所以：同一个入口，页内加一个 tab，MCP 那半边只读。

## Considered Options

- **新开一个插件 / 第二个左侧栏入口**：职责干净，可以独立发版；但左侧栏多一行，两个面板各有一套表头、筛选、页脚样式，用户还要记「技能去哪、MCP 去哪」。直接违反 ADR 0005 的结论。
- **塞进 DSH 设置页**：DSH 的 settings 契约里已经有 `mcp` 这个 entry id，但没有渲染方；要做就得实现宿主的 settings 页面契约，等于把插件绑死在一个内部 API 上。
- **同页加 tab（选这条）**：左侧栏仍是一行，页面骨架（表头 sticky、卡片内滚动、筛选行、页脚）整套复用；代价是页面名要改，GLOSSARY 与 README 四处同步，且用户会在一个页里看到两类东西。
- **不做，直接用市场里现成的**：也是合理选项。放弃的理由只有一个：那些插件都不解释「为什么这台没连上」，而这正好是本面板已有的性格（技能那边也在解释「为什么它没升级」）。

## Consequences

- 宿主侧**不硬注入** `mcpManager`：`inject` 保持 `['webServer']`，请求时 `ctx.get('mcpManager')`。硬注入会让旧宿主上整个插件激活失败，技能面板跟着一起死。
- 新增两条只读路由 `/dsh-skills-panel/mcp` 与 `/dsh-skills-panel/mcp/probe`；`probe()` 会临时起一次连接（可能拉起进程），所以只挂在明确的展开动作上，15 秒超时、60 秒缓存、在途复用。
- 面板**只读**：不提供写能力：不写 `cordis.patch.yml`、不启用停用、不 `restart()`。写与运维动作（启停、重启、增删改）留给第二版一起设计，避免出现「点了能治病」的假象——restart 治不了配置错误，只会让失败循环重来。
- 凭据边界写死：`env` / `headers` **只有名字进 payload**，值在宿主侧就剥掉。`${credential:REF}` 引用的 `~/.dsh/.credentials.yaml` 内容一概不读。
- 页面与左侧栏的显示名定为**能力库**（`locale/*.json` 同步），包名 `dsh-skills-panel` 与行 id 不变——改包名要连带改客户端模块 id，上一次就是因为这个整行不出现（commit `3e930f4`）。
- ADR 0005 的「只有一个入口」继续成立，只是那个入口现在有两个 tab；`GLOSSARY.md` 的「技能库」收窄成 tab 名，新增「本地能力」「MCP 服务器」「服务器状态」「探针」。
- UI 选型：三版原型（平表 / 卡片流 / 主从）里选**主从**——左边一列服务器，右边选中那台的详情。三台以上、工具几十个时，平表的展开区会把整行撑开，主从能反复切着看。原型存 `prototype/mcp-panel` 分支，不留在 main。
- **MCP 有两套挂载方式**：`mcp-manager` 管它自己 `config.servers` 里的服务器；面板第一次只读 `mcpManager.list()`，而本机三台全是裸 `dsh-mcp-client` 行，于是显示成「一台都没配」。修法是**以工具表为准**（`ctx.tools.view()` 里 `mcp__<服务器>__<工具>`），`mcpManager` 只补状态细节。教训写进 `CODING_STANDARDS.md`：一个数据源的空结果不等于事实为空。
- **只读视图给不了传输方式**：`mcpManager.list()` 与 `probe()` 都不带 `command` / `url` / `env`；要显示它们就得解析 profile 的 `cordis.patch.yml`（注释、`!!js` 标签、四层 patch 合并），脆且越界。所以详情只放运行时能给的东西，顺带整个 payload 里没有凭据面。
- 交付物：`.scratch/mcp-readonly/spec.md`（接口、界面、降级、验收）。
