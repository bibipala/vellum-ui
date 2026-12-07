# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

v3.0 全面优化与重构（按四阶段依次验收并提交，每阶段通过 `pnpm check`）：

- [x] **阶段 1：高危 Bug、安全修复与 WebKitGTK 专项**（已完成并验收通过）
- [x] **阶段 2：文档、文档站、构建产物与测试体系升级**（已完成并验收通过）
- [x] **阶段 3：底层架构重构（核心引擎去摩擦）**（已完成并验收通过）
- [x] **阶段 4：v3.0 公开 API 统一、能力补齐与迁移文档**（已完成并验收通过）

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 改用 `dense`（与 SegmentedBar 一致）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 三个入口不变：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
