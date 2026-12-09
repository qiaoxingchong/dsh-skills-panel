# GitHub 当主仓库，npm 当分发渠道

2026-12 的转向。中间试过一阵「本机目录是主仓库、GitHub 只挂 Release tgz」，看过社区里同类的 `dsh-agent-compare`（MIT、公开源码、每版一个 tag/release、npm 包 `dsh-agent-compare@3.6.1`，Release 资产基本是空的）之后，改回常规开源形态：**GitHub 存源码与历史，npm 存能装的东西**，Release 的 tgz 降级成备用渠道。

## Considered Options

- **本机主仓库 + GitHub 只发版**：省事，不用维护 CI、许可、变更记录；代价是别人没法 clone、看 Issue、跟 PR，DSH 的「添加插件」也装不到（那一页要 npm 包名）。
- **GitHub 主仓库 + npm 分发（选这条）**：和市面上同类插件一致，装的人一条命令，开发者该有的东西（LICENSE、CHANGELOG、CI）齐了。
- **GitHub 主仓库 + 只发 Release tgz**：也能装，但每次升级要让用户复制粘贴一长串 URL；插件页那条路走不通。

## Consequences

- 包名必须带 scope：`@qiaoxingchong/dsh-skills-panel`（`dsh-skills-panel` 在 npm 上已被别人占用），`package.json` 用 `publishConfig.access = public` 发公开 scoped 包。
- 插件自己的 `cordis.patch.yml` 里 bundle `name`、本机 profile 的依赖键与 `dsh.profile.bundles` 一起改成 scoped 名；本机的 `node_modules/@qiaoxingchong/dsh-skills-panel` 仍是 `link:` 指向仓库目录，开发流程不变。
- 新增 `LICENSE`（MIT）、`CHANGELOG.md`、`.github/workflows/ci.yml`（语法检查 + 打包内容 + 客户端自检）。`package.json` 去掉 `private`，`files` 补上这两个新文件。
- HTTP 路由前缀保持 `/dsh-skills-panel/*` 不变：改包名不该让已经装上的面板和脚本失效。
- 发版顺序固定成：bump 版本 + 记 CHANGELOG → `npm publish` → 打 tag 并推 main → `gh release create` 挂 tgz。
