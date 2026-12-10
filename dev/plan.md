# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

- 3.0.1（2026-12-10）已发布：TreeSelect 搜索后回车选中。
- 未发布：皮肤机制（ThemeProvider 的 `skin`、表面角色与运动令牌）；TreeSelect 的键盘匹配跟随实际的筛选。
- 液态玻璃皮肤已放弃（维护者决定），机制保留；组件库不内置皮肤。

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 改用 `dense`（与 SegmentedBar 一致）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 三个入口不变：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`。以后内置皮肤时再加入口（全部皮肤一个入口）。
- 皮肤的 CSS 以字符串随 JS 发布，由 ThemeProvider 注入；不新增 CSS 入口。
- 组件样式模块不在级联层里：皮肤改不了组件的声明，只能通过表面令牌（和元素上的自定义属性）生效。缺什么就先在核心
  补令牌或钩子。
- 表面角色：`canvas`、`card`、`floating`、`dialog`，控件类 `control`、`prominent`、`field`、`track`、`thumb`、
  `knob`。`thumb` 在文字之下（深色模式要暗），`knob` 始终是亮的，所以分开。
  提示（Tooltip）是反色表面，不属于任何角色；FilePreview 的文档页不是卡片；危险色的次要按钮保持自己的颜色。
- 有交互状态的角色，状态也读角色令牌（`hover-bg`、`active-bg`、`focus-bg`、`active-shadow`），否则悬停时半透明
  的控件变回实色。实心主按钮（`prominent`）不换底色，只换阴影与背景滤镜，保证文字对比度。
- 运动令牌（`thumb` 的前沿 / 后沿时长与缓动、`knob` 的按下拉宽、`control` / `prominent` 的按下缩放）默认等于
  原来的动效；按下缩放的回退是 `none`。
- 皮肤不直接选 antd 的类名；antd 的内部结构由核心的 base.css 处理（如日期面板内层的底色）。
- 表面令牌默认不编译（未设置），由皮肤设置；组件 CSS 用 `var(--vl-surface-…, 现在的值)` 回退。
- 仍由 antd 渲染的弹层（Select、DatePicker、Cascader 等）的表面选择器在核心内部维护一份（theme/surfaces.ts），
  皮肤运行时从这里读，不作为公开 API。
- 皮肤的 CSS 套在 `@scope ([data-vl-skin=ID]) to ([data-vl-skin]:not([data-vl-skin=ID]))` 里；嵌套实例关闭皮肤时
  写 `data-vl-skin="none"` 并把外层皮肤的令牌重置为 `initial`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
