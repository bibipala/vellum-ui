# 计划

只记当前目标、待办和仍然有效的决定。完成的工作看 git 历史和 CHANGELOG。

## 当前

v3.0 全面优化与重构（按四阶段依次验收并提交，每阶段通过 `pnpm check`）：

- [x] **阶段 1：高危 Bug、安全修复与 WebKitGTK 专项**（已完成并验收通过）
- [x] **阶段 2：文档、文档站、构建产物与测试体系升级**（已完成并验收通过）
- [ ] **阶段 3：底层架构重构（核心引擎去摩擦）**
  - 主题引擎：嵌套/作用域 `ThemeProvider` + React 19 `<style href precedence>` SSR + 三层 `@layer vellum-defaults, antd, vellum` + 单次 `deriveColors` 与统一派生色 + Context 版 `useReducedMotion` + 拆出 `BuiltinEmpty` 解耦依赖图 + 清除渲染期 `dayjs.locale()` 副作用
  - `Form` 去 `ErrorProbe` 化（`onFieldsChange` + 包装 `FormInstance` + `FormDisabledContext` + `FieldLabelContext` 桥接）
  - `Upload` 纯原生重写；原生 `DialogLayer` + `FloatingLayer` 替换全部 antd 弹层并移除 `appModal.ts`
  - 轻量基础/选择/展示控件原生化（`Button` 家族、`Switch`、`Checkbox`、`Radio`、`Segmented`、`Alert`、`Skeleton`、`Breadcrumb`、`Steps`、`Tabs`、`Loading`），`PromptInput` 去 antd `TextArea` 并懒加载 `FilePreview`
- [ ] **阶段 4：v3.0 公开 API 统一、能力补齐与迁移文档**
  - 统一 React 19 `ref`（去 `forwardRef`、消 `*Inner` 泄漏、`FocusOptions` 重命名、补选择器 `ref`）
  - 统一 `BaseProps`/`testId`/`aria-label`、弹层 `open`/`defaultOpen`/`onOpenChange`、表单字段与选项（`InputNumber.variant`、`TreeSelectOption.label`、`Select`/`Cascader` 搜索与筛选、`Form.useWatch`/`Form.List`/`setFields` 等）
  - 统一菜单、集合（`Tree.items`）、`Icon` 单 `icon` prop、`Splitter`/`SplitView`、`DataTable` 受控 `columnState`、Charts 受控状态与 `renderer`、AI 受控展开与 `StreamResponseError.response`
  - 清理主题/旧导出与可选字体 peer；更新 `docs/`、`etc/*.api.md`、`CHANGELOG.md`、`MIGRATION.md`，全量验证（`pnpm check`、`pnpm test:package`、`pnpm site:build`）

## 仍然有效的决定

- 只有一种密度（舒适）。ListItem 自己的 `density` 属性保留（或在 3.0 与 `SegmentedBar` 统一命名）。
- 卡片内边距 24px：Panel、ChartContainer，自定义卡片用 `--vl-space-5`。
- 三个入口不变：`vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai`。
- AppShell 宽布局收起：列宽立即变化，主区域沿弹簧滑回。
- Descriptions 用原生 `dl`，多列等宽。
- FilePreview 用 `renderMarkdown` 渲染 Markdown，核心入口不含 Markdown 解析器。
- 退出时长令牌保留三个（120 / 140 / 200 ms）；`vl-fade-in` / `vl-fade-out` 保留（View Transitions 只接受关键帧）。
- 按名称的图标不做懒加载。
