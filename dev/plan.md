# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

- 3.0.0（2026-12-07）：完成全部四个阶段优化与重构（安全/WebKitGTK/组件修复、文档站与打包升级、主题引擎/Form/Upload/弹层与轻量控件原生化、v3.0 公开 API 统一与可选字体 peer）。

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 改用 `dense`（与 SegmentedBar 一致）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 三个入口不变：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
