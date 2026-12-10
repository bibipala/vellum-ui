# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前：皮肤扩展点 + 液态玻璃皮肤（3.1）

风格变体做成皮肤，放在 `main` 里，从新入口 `vellum-ui/skins` 导出；不开长期风格分支。第一个皮肤是液态玻璃
（Chromium 上有真折射，其他引擎退回毛玻璃）。

### 液态玻璃 v2（维护者反馈：缺少通透感，很多组件没有真液态，侧栏选中与切换缺少液态感）

- [ ] C. WebKitGTK 退化外观同步调整（更通透的毛玻璃），复测性能。

### 待办

- [ ] 维护者验收液态玻璃的外观（截图已给出）。
- [ ] 玻璃卡片里的不透明吸顶表头（DataTable、ChartContainer 的表格视图）在半透明卡片中显得像实心块：需要时在核心
      补表头的表面令牌。
- [ ] 液态玻璃控件在 WebKitGTK 上的开销：页面上很多带背景模糊的小控件，需要时再测量。

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 改用 `dense`（与 SegmentedBar 一致）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 入口：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`，加上 `vellum-ui/skins`（全部皮肤一个入口，靠 tree-shaking
  去掉没用的皮肤）。
- 皮肤的 CSS 以字符串随 JS 发布，由 ThemeProvider 注入；不新增 CSS 入口。
- 组件样式模块不在级联层里：皮肤改不了组件的声明，只能通过表面令牌（和元素上的自定义属性）生效。缺什么就先在核心
  补令牌或钩子。
- 表面角色：`canvas`、`card`、`floating`、`dialog`，控件类 `control`、`prominent`、`field`、`track`、`thumb`、
  `knob`。`thumb` 在文字之下（深色模式要暗），`knob` 始终是亮的，所以分开。
  提示（Tooltip）是反色表面，不属于任何角色；FilePreview 的文档页不是卡片；危险色的次要按钮保持自己的颜色。
- 有交互状态的角色，状态也读角色令牌（`hover-bg`、`active-bg`、`focus-bg`、`active-shadow`），否则悬停时玻璃
  变回实色。实心主按钮（`prominent`）不换底色，只换高光阴影与背景滤镜，保证文字对比度。
- 控件不折射（滑块的宽度在动画中变化，按钮数量多）：只用半透明、模糊与高光。
- 皮肤不直接选 antd 的类名；antd 的内部结构由核心的 base.css 处理（如日期面板内层的底色）。
- 表面令牌默认不编译（未设置），由皮肤设置；组件 CSS 用 `var(--vl-surface-…, 现在的值)` 回退。
- 仍由 antd 渲染的弹层（Select、DatePicker、Cascader 等）的表面选择器在核心内部维护一份（theme/surfaces.ts），
  皮肤运行时从这里读，不作为公开 API。
- 皮肤的 CSS 套在 `@scope ([data-vl-skin=ID]) to ([data-vl-skin]:not([data-vl-skin=ID]))` 里；嵌套实例关闭皮肤时
  写 `data-vl-skin="none"` 并把外层皮肤的令牌重置为 `initial`。
- 液态玻璃的折射：模糊放在 SVG 滤镜内部、折射之前，不在 `url()` 后面接 CSS `blur()`（Chromium 会在斜面留下清晰
  条带）。边缘向外取样（滤镜区域外扩、外围铺中性色）。折射给 floating、dialog、control、field、thumb、knob；卡片与
  轨道不加背景滤镜（Chromium 的背景根会挡住里面的玻璃）。
- 液态玻璃不画白色描边：阴影只有投影；高光是左上角的细光斑加右下角的弱反光，强度按明暗模式（深色 0.28）。
- 液态玻璃不改画布：保持默认的干净底色，背景由使用方用 `surface-canvas-bg` 设置。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
