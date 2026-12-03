# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

- 2.0.0 已发布（2026-11-27）。
- 未发布：Panel 默认内边距 24px，ChartContainer 与它对齐（CHANGELOG `[Unreleased]`）。

## 待决定

- 只保留舒适密度。紧凑密度是公开 API（`Density`、ThemeProvider 的 `density` / `defaultDensity` / `onDensityChange`、
  `useTheme().setDensity`、`componentTokens(density)`），按 AGENTS.md 要先在次版本废弃、下一个主版本删除。

## 待办

- `media-image` 受控关闭的测试捕获到的过渡总被组件取消，没有真正验证飞回缩略图；改为等待真正的飞回过渡。

## 仍然有效的决定

- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- antd 与本库 CSS 的悬停、按下色不统一，保持现状；统一的补丁在 `dev/review/unify-derived-colors.patch`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
