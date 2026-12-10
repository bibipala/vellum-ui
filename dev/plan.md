# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前：皮肤扩展点 + 液态玻璃皮肤（3.1）

风格变体做成皮肤，放在 `main` 里，从新入口 `vellum-ui/skins` 导出；不开长期风格分支。第一个皮肤是液态玻璃
（Chromium 上有真折射，其他引擎退回毛玻璃）。

### 阶段

1. 核心扩展点（默认外观不变）
   - [ ] 表面角色：组件的表面元素输出 `data-vl-surface`，背景、阴影、背景滤镜读 `--vl-surface-<角色>-*`，未设置时
         回退到现在的取值。
   - [ ] `SkinDefinition` 类型与 ThemeProvider 的 `skin` 属性：令牌并入主题（两种模式各自叠加），CSS 注入
         `vellum-skin` 层，`setup` 运行时按皮肤引用计数挂载 / 卸载；`data-vl-skin` 写到 `<html>`、嵌套作用域和弹层。
   - [ ] 级联层顺序加 `vellum-skin`（base.css、global.css、ThemeProvider）。
2. `vellum-ui/skins` 入口与液态玻璃皮肤
   - [ ] 入口接线：构建、exports、API 报告、文档模型、llms.txt、发布检查、安装包冒烟、边界测试。
   - [ ] 液态玻璃：令牌（半透明底、边缘高光阴影、背景滤镜、圆角）、CSS、运行时（Chromium 按元素尺寸生成位移图
         折射；其他引擎毛玻璃；减少透明度时不透明）。
   - [ ] 指南 `docs/<语言>/guides/skins.md`；CONTRIBUTING 的入口与术语表。
3. 文档站皮肤切换，给维护者看截图验收。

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
- 仍由 antd 渲染的弹层（Select、DatePicker、Cascader 等）的表面选择器在核心内部维护一份，皮肤运行时从这里读，
  不作为公开 API。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
