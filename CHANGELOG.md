# 变更记录

本项目从 0.2.7 起公开发布（npm 包 `@qiaoxingchong/dsh-skills-panel`，GitHub 同名仓库）。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]

### 变更
- 包名改为 `@qiaoxingchong/dsh-skills-panel`（原 `dsh-skills-panel` 在 npm 上已被占用），准备发布带 scope 的公开包。
- 补 MIT 许可证、本变更记录、GitHub Actions 的 CI（语法检查 + 打包内容 + 客户端自检）。

## [0.2.7] - 2026-12-09

首个公开版本。插件只注册一个入口：左侧栏「全局面板」里的「技能库」宽表。

### 新增
- 按来源仓库分组列出本机技能，显示中文名与中文描述（来自侧置的 `labels.json`，不改 SKILL.md）。
- 检查上游新版（GitHub API）与一键更新；更新直接覆盖本地技能目录，不留旧版备份。
- GitHub 令牌可在页面内填写，文件优先于环境变量、立即生效；额度不足或被拒绝会写在状态行。
- 宽表：表头 sticky、卡片内滚动、页脚常驻；页脚有「打开标签文件」（宿主用记事本打开）。

### 移除
- 设置页「技能库」与右侧栏页签两个入口（只留左侧栏全局面板）。
- 更新前的旧版备份（`~/.dsh/skills-panel/backup/<时间戳>/`）。

### 修复
- 「打开标签文件」点了没反应：这台机器没有 `.json` 文件关联，改用记事本打开。
- 宽表内容被窗口边缘裁掉：按裁剪盒实测高度布局，改成卡片内滚动。
