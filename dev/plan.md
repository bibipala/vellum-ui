# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

- 2.1.0（2026-12-04）：删除紧凑密度，Panel 默认内边距 24px。

## 待办

- `media-image` 受控关闭的测试捕获到的过渡总被组件取消，没有真正验证飞回缩略图；改为等待真正的飞回过渡。

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 自己的 `density` 属性保留。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- antd 与本库 CSS 的悬停、按下色不统一，保持现状；统一的补丁在 `dev/review/unify-derived-colors.patch`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
