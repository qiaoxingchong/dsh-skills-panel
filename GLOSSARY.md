# SkillManagement

这个仓库是「技能库」插件（npm 包 `@qiaoxingchong/dsh-skills-panel`，目录名仍叫 SkillManagement）的源码主仓库，只放插件代码；技能快照在本机另一个独立仓库里，不进这里。

## Language

**插件源码（Plugin source）**：
本仓库根目录的 `index.js`（宿主侧）、`client.js`（左侧栏全局面板的宽表 UI）、`package.json`、`cordis.patch.yml`、`locale/`。DSH 通过 profile 的 `link:` 直接加载这个目录。
_Avoid_: 插件代码、插件包

**技能快照（Skill snapshot）**：
本机技能的只读拷贝，住在另一个独立仓库（`skills/<owner__repo>/<slug>/`），由那里的 `scripts/sync-panel.ps1` 重建。不是安装目录，改它不影响面板，也不在本仓库里。
_Avoid_: 技能仓库、技能源

**技能（Skill）**：
一个含 `SKILL.md` 的目录，按需加载进对话的指令集；它有**来源仓库**、**位置**和**根目录**三个属性。
_Avoid_: 能力、工具、prompt 包

**插件（Plugin）**：
扩展 DSH 本体的代码包，有自己的宿主侧与客户端生命周期。**技能**不是**插件**，两者在界面上并列出现是刻意的。
_Avoid_: 扩展、模块、addon

**专家（Expert）**：
Agency 名册里的领域角色，可被召唤成 subagent 的完整人设。既不是**技能**也不是**插件**。
_Avoid_: Agent、角色、人格

**技能库（Skills Hub）**：
**本地能力**页里的**技能**那一半：按**来源仓库**分组列出本机技能、检查上游新版、一键更新。它现在是一个 tab，不再是整页。
_Avoid_: 技能面板（旧名）、技能管理、技能中心

**本地能力（Local capability）**：
左侧栏唯一那个入口打开的东西：页内两个 tab，**技能**与**MCP 服务器**。左侧栏仍只有一行，显示名叫「能力库」。
_Avoid_: 能力、工具集、集成

**MCP 服务器（MCP server）**：
按 MCP 协议暴露工具的一个进程或 HTTP 端点，由宿主的 `mcp-manager` 承载；它的名字就是工具命名空间 `mcp__<name>__<tool>`。
_Avoid_: 连接器、MCP 服务、mcp

**服务器状态（Server state）**：
**MCP 服务器**的六个运行时状态：`connecting`、`connected`、`reconnecting`、`waiting-credentials`、`failed`、`disabled`。面板给中文说法，并在下面补一句人话原因。
_Avoid_: 健康度、健康状态、在线状态

**探针（Probe）**：
对一台**MCP 服务器**临时起一次连接、列工具、关掉。不动配置、不改状态；面板里 60 秒缓存、15 秒超时、一次最多 512 个工具名。
_Avoid_: 测试连接、ping、健康检查

**来源仓库（Source repo）**：
**技能**安装时登记的 `owner/repo`，用于检查上游新版与一键更新；没有登记的归「本机」，只能看不能更新。

**位置（Location）**：
**技能**属于用户级还是工作区级。宽表不再单列一栏，它留在宿主数据里（`locationKind`、`location`），是**根目录**之外的另一个属性。
_Avoid_: 路径、目录（那说的是**根目录**）

**根目录（Root）**：
**技能**实际住的那个目录，共四种：`~/.agents/skills`、`~/.dsh/skills`、`<工作区>/.agents/skills`、`<工作区>/.dsh/skills`。宽表的「技能路径」下拉按它筛，选项后面跟该目录里的**技能**条数；同名**技能**只出现在首次扫到的根目录下。
_Avoid_: 位置（那是层级）、技能根、路径（太泛）

**全局面板（Global panel）**：
左侧栏「全局面板」列表里的一行，点开占满主区的一整页。它是**技能库**唯一的入口，不是独立功能。
_Avoid_: 侧边栏插件、小面板、宽表页
