# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前：皮肤扩展点 + 液态玻璃皮肤（3.1）

风格变体做成皮肤，放在 `main` 里，从新入口 `vellum-ui/skins` 导出；不开长期风格分支。第一个皮肤是液态玻璃
（Chromium 上有真折射，其他引擎退回毛玻璃）。

### 待办

- [ ] 文档站：外观菜单加皮肤切换（默认 / 液态玻璃），截图给维护者验收（Chromium 与 WebKitGTK 各一套）。
- [ ] 玻璃卡片里的不透明吸顶表头（DataTable、ChartContainer 的表格视图）在半透明卡片中显得像实心块：需要时在核心
      补表头的表面令牌。
- [ ] 控件类表面角色（按钮、轨道、选中滑块）：液态玻璃需要时再加。

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 改用 `dense`（与 SegmentedBar 一致）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 入口：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`，加上 `vellum-ui/skins`（全部皮肤一个入口，靠 tree-shaking
  去掉没用的皮肤）。
- 皮肤的 CSS 以字符串随 JS 发布，由 ThemeProvider 注入；不新增 CSS 入口。
- 组件样式模块不在级联层里：皮肤改不了组件的声明，只能通过表面令牌（和元素上的自定义属性）生效。缺什么就先在核心
  补令牌或钩子。
- 表面角色：`canvas`、`card`、`floating`、`dialog`。提示（Tooltip）是反色表面，不属于任何角色；FilePreview 的
  文档页不是卡片。控件类角色（按钮、轨道、滑块）等液态玻璃试点需要时再加。
- 表面令牌默认不编译（未设置），由皮肤设置；组件 CSS 用 `var(--vl-surface-…, 现在的值)` 回退。
- 仍由 antd 渲染的弹层（Select、DatePicker、Cascader 等）的表面选择器在核心内部维护一份（theme/surfaces.ts），
  皮肤运行时从这里读，不作为公开 API。
- 皮肤的 CSS 套在 `@scope ([data-vl-skin=ID]) to ([data-vl-skin]:not([data-vl-skin=ID]))` 里；嵌套实例关闭皮肤时
  写 `data-vl-skin="none"` 并把外层皮肤的令牌重置为 `initial`。
- 液态玻璃的折射：模糊放在 SVG 滤镜内部、折射之前，不在 `url()` 后面接 CSS `blur()`（Chromium 会在斜面留下清晰
  条带）。只有 floating、dialog 折射；卡片只用毛玻璃（内容层）。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
