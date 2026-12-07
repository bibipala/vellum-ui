[English](../../en-US/guides/building-pages.md) | **简体中文**

# 搭建页面

使用 vellum-ui 的组件与语义参数构建风格一致的应用页面。本指南介绍组件选型、应用框架、页面布局、交互状态与内容格式，并提供列表、详情、设置等常见页面的组合方式与完整配方。

## 原则

1. **组合现有组件。** 应用框架使用 AppShell 与 Nav，页面结构使用 Page、SplitView、Panel、Section、Toolbar，布局使用 Stack、Inline、Grid、Box，内容使用 ListItem、Pill、Text、DataTable 等。标准的列表页、详情页、主从页与设置页无需自定义 CSS。
2. **通过语义参数调整外观。** 组件不接收 `style` 与 `className`，此约束由 TypeScript 检查：
   - 间距取 0 到 8 的档位：`gap={4}`、`padding={2}`（0、4、8、12、16、24、32、48、64px）；
   - 颜色取色调 `tone`，如 `tone="danger"`、`tone="secondary"`；
   - 尺寸取 `size="sm"`、`"md"`、`"lg"`；外观取 `variant`。

   支持的取值见[接口约定](conventions.md)。组件能力不足时，应提出新增参数的需求，避免重复实现。产品特有的视觉效果遵循[自定义样式](custom-styles.md)。
3. **完整呈现交互状态。** 加载、空、错误、提交与确认均有对应组件（见[状态](#状态)）。不要用空表格掩盖加载错误。

按照 [README](../../../README.zh-CN.md) 在应用根部配置 `ThemeProvider` 与 `App`，再将页面放入 AppShell（见[应用框架](#应用框架)）。以下示例均基于此配置。`App` 为 `useMessage` 与 `useConfirmDanger` 提供上下文。

## 需求 → 组件

| 需求 | 推荐组件 | 避免 |
| --- | --- | --- |
| 应用的框架：顶栏、侧栏导航、主内容区 | AppShell，`sidebar` 中放 Nav，`header` 中放 AppShell.Toggle | 自己写布局；用 Segmented 或 Tabs 当导航 |
| 带标题、说明与主操作的页面 | Page（`title`、`subtitle`、`actions`、`toolbar`） | 自己写标题行 |
| 列表上方的搜索、筛选、视图切换 | Toolbar（输入放在子元素中，操作放在 `actions`）；DataTable 用它自己的 `toolbar` | 给输入框设宽度：工具栏会统一宽度 |
| 左侧选择、右侧看详情 | SplitView（全屏界面用 `variant="flush"`） | 用 CSS grid 写两栏 |
| 一块独立的内容（表格、列表、表单） | Panel（表格与列表加 `flush`） | 带描边的 Box，或自己写卡片 |
| 页面或面板中带标题的分段 | Section | 自己写小标题与间距 |
| 纵向、横向排列 | Stack、Inline，用 Spacer 把元素推开 | 在 CSS 里写 flex、gap、margin |
| 格子、卡片墙、多栏 | Grid（`columns`，或用 `minColumn` 按宽度自动填充；更宽的格子用 `Grid.Item span`） | `grid-template-columns` |
| 列表的一行（会话、成员、文件、搜索结果） | ListItem（`leading`、`meta`、`actions`、`selected`、`onClick`） | 自己写悬停与选中样式 |
| 状态、标记、标签 | Pill（状态加 `dot`） | 同一个状态在两个页面用不同的样式 |
| 未读数、待办数 | CountBadge（需要关注的用 `tone="accent"`） | 自己写胶囊 |
| 在线、运行、失败等状态圆点 | StatusDot，并写 `aria-label`；头像上用 Avatar 的 `status` | 用 CSS 画彩色圆点 |
| 次要文字、编号、金额、时间 | Text（`tone`、`mono`、`numeric`、`truncate`、`as="time"`） | `.muted`、`.mono` 之类的类名 |
| 有名称与控件的设置项 | 放在 Panel 中的 SettingRow | 手工排列「文字 + 开关」 |
| 图标、只有图标的按钮 | Icon、IconButton（`label` 必填），图标写图标名或 Lucide 的图标组件（[图标](#图标名称或组件)） | 直接渲染图标库的图标 |
| 操作 | Button：主操作用 `variant="primary"`（每个区域一个），危险操作加 `tone="danger"` | 并排放几个主按钮 |
| 表格行内操作、可点击的名称、卡片上的「查看」 | LinkButton（移除类操作用 `tone="danger"`） | 把 Button 做成链接的样子 |
| 菜单中的更多操作 | Dropdown（`menu.items` 中写图标），右键用 ContextMenu | 用 Popover 放一列按钮 |
| 表格 | 放在 `<Panel flush>` 中的 DataTable：自己的列定义、排序、多选、`bulkActions`，分页放在 `footer` | Ant Design 的 Table（不导出） |
| 长列表（上千行）、聊天、图片墙 | VirtualList、MessageList、ImageGrid | 一次渲染全部 |
| 一条记录的只读字段 | Descriptions | 用 Text 拼「标签：值」的网格 |
| 表单 | Form、Form.Item 与本库的输入组件 | 导入 antd；按 antd 的属性写（见[接口约定](conventions.md#如果你熟悉-ant-design)） |
| 简短的任务、列表旁的详情 | Modal、Drawer；内容用 Stack 与 Section 排版 | 为两个字段的表单单独开一个页面 |
| 图表与数字 | LineChart、AreaChart、BarChart、PieChart、DonutChart、ScatterChart、Heatmap、Statistic、Sparkline、SegmentedBar、Progress | 另用一个自带配色的图表库 |
| AI 对话 | MessageList、Message、MessageActions、PromptInput、PromptSuggestions、Markdown、useStream | 每收到一段文字就重新渲染全部消息的列表 |
| 快捷键 | useHotkeys；用 Kbd 显示 | 在 `window` 上监听 `keydown` |

每个组件都有一页示例与属性表，见[组件总览](../README.md)。

## 应用框架

使用一个 AppShell 包裹应用页面：`header` 为顶栏，`sidebar` 放置 Nav，子元素为当前页面。AppShell 占满视口，页面与侧栏独立滚动。AppShell.Toggle 可将侧栏收起为图标；在窄视口中，侧栏以抽屉形式打开。主内容区提供跳转链接与用于页面切换的 `vl-main` 名称。

带 `href` 的 Nav 项渲染为链接，支持在新标签页中打开。`onSelect` 将选中项的 key 传给应用的路由逻辑。

```tsx
<AppShell
  header={<><AppShell.Toggle /><Text weight="semibold">Acme</Text><Spacer /><UserMenu /></>}
  sidebar={<Nav items={NAV} value={currentKey} onSelect={navigate} />}
>
  <ProjectsPage />
</AppShell>
```

通过 `collapsed` 与 `onCollapsedChange` 控制收起状态，并在应用中持久化，以便再次访问时恢复。全屏界面使用 `<AppShell flush>`，使贴边的 SplitView 延伸到视口边缘。

## 页面骨架

[页面配方](#页面配方)提供这些布局的完整可运行示例。

**列表页**：Page 之下是装着表格的 Panel；搜索与筛选放在表格的工具栏中，批量操作出现时原地替换它们。

```tsx
<Page title="Projects" subtitle="Active and archived projects" actions={<Button variant="primary">New project</Button>}>
  <Panel flush>
    <DataTable
      aria-label="Projects"
      columns={columns}
      rows={rows}
      rowKey={(p) => p.id}
      toolbar={<Input.Search aria-label="Search projects" placeholder="Search by name" allowClear onSearch={setSearch} />}
      footer={<Inline justify="end"><Pagination size="sm" current={page} total={total} onChange={setPage} /></Inline>}
    />
  </Panel>
</Page>
```

**详情页**：记录的名称作标题，用 `back` 回到列表；字段放在 Panel 中用 Descriptions 展示；相关记录放在 Section 或 Tabs 中。

```tsx
<Page title={project.name} subtitle={`Owned by ${project.owner}`} back={{ label: 'Back to projects', href: '/projects' }} actions={<Button>Edit</Button>}>
  <Panel title="Details">
    <Descriptions column={2} items={[{ key: 'key', label: 'Reference', children: <Text mono>{project.key}</Text> }]} />
  </Panel>
  <Section title="Activity">…</Section>
</Page>
```

**主从页**：`fill` 让主从分栏占满剩余高度，两侧各自滚动。

```tsx
<Page title="Teams" fill>
  <SplitView
    aside={
      <Stack gap={1} padding={2}>
        {teams.map((t) => (
          <ListItem key={t.id} title={t.name} meta={<CountBadge count={t.size} />} selected={t.id === selectedId} onClick={() => select(t.id)} />
        ))}
      </Stack>
    }
  >
    {selected ? <TeamMembers team={selected} /> : <EmptyState icon="users" title="Select a team" fill />}
  </SplitView>
</Page>
```

**全屏界面**（聊天、看图）不用 Page：根元素是放在 `<AppShell flush>` 中的 `<SplitView variant="flush">`，高度由 AppShell 提供。

**设置页**：窄页面；每组设置是 Section 中的一个 Panel，里面是若干 SettingRow。

```tsx
<Page title="Settings" width="narrow">
  <Section title="Notifications">
    <Panel>
      <SettingRow title="Weekly digest" description="A summary every Monday" control={<Switch checked={digest} onChange={toggleDigest} />} />
    </Panel>
  </Section>
</Page>
```

SettingRow 为 `control` 中的组件库表单控件提供标题与说明，作为无障碍名称与描述。控件已有显式无障碍名称，或位于同时设置 `name` 与 `label` 的 Form.Item 中时，保留自身名称；其他情况下无需额外设置 `aria-label`。

**仪表盘**：一个由 Statistic 指标卡组成的 Grid（每张指标卡一个 Panel），下面是图表的 Grid。图表自己就是卡片，不要再放进 Panel（必须放在 Panel 中时加 `plain`）。

## 状态

| 状态 | 组件 | 说明 |
| --- | --- | --- |
| 页面首次加载 | PageSkeleton（`variant`：`list`、`detail`、`split`） | 形状与最终页面一致。 |
| 局部的短暂加载（抽屉、对话框、面板、主从分栏的一侧） | Loading（`fill` 在区域中居中） | 整个页面用 PageSkeleton。 |
| 页面的一部分在加载 | Skeleton | 形状与替换它的内容一致。 |
| 刷新（翻页、搜索、筛选、排序） | 保留旧数据；DataTable、图表、Statistic、SegmentedBar 的 `loading` | 行或图形保留，加载指示 200ms 后才出现。 |
| 没有数据 | EmptyState（面板与列表中用 `size="sm"`；DataTable 用 `empty`） | 说明为什么是空的，在 `action` 中给出下一步。搜索没有结果时说明这一点，并提供清除筛选。 |
| 加载失败 | 带 `onRetry` 的 ErrorState；DataTable 与图表接收 `error`、`onRetry` | `message` 是给用户看的文字，不是原始异常。 |
| 提交中 | Button 的 `loading`、Modal 的 `okLoading` | 防止重复提交；宽度不变。 |
| 操作结果 | `useMessage()`：`success`、`error`、`info`、`warning`、`loading` | 简短；最多同时 3 条；同一个 `key` 原地更新。 |
| 可恢复的操作（归档、移出、移到回收站） | `useMessage().undoable({ content, onUndo })` | 直接执行并提供「撤销」（6 秒），不弹确认。 |
| 不能操作（没有权限、没有选择） | Button、IconButton、LinkButton、PromptInput 的 `disabled` 加 `disabledReason` | 悬停与键盘聚焦时显示原因，读屏也能读到。 |
| 不可恢复的操作（删除、清除数据） | `useConfirmDanger()`，用 `confirmText` 要求输入对象名称 | 焦点先在「取消」上；有 `confirmText` 时，输入名称之前「确认」不可用。 |
| 触发元素旁的轻量确认 | Popconfirm（`okTone="danger"`） | 影响较小的操作，如移除一项授权。 |
| 开关的修改失败 | Switch 的 `checked` 立即更新，失败时回滚并 `message.error` | 立即生效的设置用 Switch；用按钮保存的设置用表单控件。 |
| 流式出现的回复 | Message 的 `status`：`streaming`、带 `onRetry` 的 `error`、`stopped` | 还没有内容的流式回复在 200ms 后显示「正在生成」。 |

### 不闪

- PageSkeleton、Loading、Skeleton、DataTable 的 `loading`、图表的加载状态、Statistic、SegmentedBar 与 Message 的 `status="streaming"` 均延迟 200ms 后淡入加载指示。请求在此之前完成时不显示指示，无需叠加延迟。
- `useDelayedPending(pending)` 在 `pending` 持续 200ms 后变为 true，并至少保持 400ms，以避免闪烁。首次加载时，条件中同时包含 `isPending`，使骨架立即挂载，并结合自身的延迟淡入与 hook 的最短显示时间。

  ```tsx
  const showSkeleton = useDelayedPending(query.isPending)
  if (query.isPending || showSkeleton) return <PageSkeleton />
  ```

- 刷新时保留旧数据，只在 hook 为 true 时在上面叠加载指示；传 `immediate`，避免再延迟一次。

  ```tsx
  const showLoading = useDelayedPending(query.isFetching)
  {showLoading && <Loading immediate />}
  ```

## 文字、数字与时间

- **编号、代码、路径、接口名**：`<Text mono>`。
- **金额、数量、计数**：用等宽数字，列才能对齐：`<Text numeric>`、Input 的 `numeric`。DataTable 的单元格与 InputNumber 已经是等宽数字；数字列用 `align: 'end'` 对齐。
- **时间**：`<Text as="time" dateTime="2026-11-07T14:30:00Z" numeric>Nov 7, 2:30 PM</Text>`。用 `Intl.DateTimeFormat` 格式化；不含时间的日期按 UTC 格式化，才不会差一天。
- **金额与精确小数**：从接口到界面再回到接口，始终是十进制字符串（`"1280.50"`）。用 `<InputNumber decimal>` 编辑，它的值、`min`、`max`、`step` 都是字符串。用 `Intl.NumberFormat` 格式化，它接受十进制字符串：`money.format(amount as Intl.StringNumericLiteral)`。永远不要对金额 `parseFloat`。图表与 Statistic 接收 number：它们显示的是便于阅读的约数，不是用来计算的金额。
- **组件库文案**（空状态、「重试」「撤销」、选择器标签）随 ThemeProvider 的 `locale` 切换；应用文案由应用的翻译提供。
- **错误**：先将异常转换为面向用户的提示，再传给 ErrorState、`error` 参数或 `message.error`。

## 图标：名称或组件

Icon 与所有 `icon` 属性（Button、IconButton、LinkButton、Pill、Avatar、EmptyState、Segmented 的选项，Nav、菜单、CommandPalette、PromptSuggestions 的项）都接受图标名或图标组件：

```tsx
import { Plus } from 'lucide-react'

<Button icon="plus">New project</Button>  // a name
<Button icon={Plus}>New project</Button>  // an icon component
```

- **图标名**（`iconNames`）写起来方便，也适合写在数据里，如运行时加载的菜单配置（这类名称先用 `isIconName` 检查）。名称只包括登记过的图标。
- **图标组件**可以是任何 Lucide 图标，不限于登记过的；也可以是其他图标库的组件、或者自己画的 SVG 组件，只要接受 `IconComponentProps`。把 `lucide-react` 加进应用自己的依赖，版本范围与 vellum-ui 的 `package.json` 兼容，包里才只有一份。
- 两种写法画出来一样，尺寸、线宽与 `tone` 都由组件库统一处理：把组件传给 `icon` 属性或 Icon（`<Icon icon={Plus} />`），不要单独渲染 `<Plus />`。
- 图标组件不会让包变小：应用只要用到接受图标名的组件（Icon、Button、IconButton、菜单……），无论传的是名称还是组件，登记过的图标都会打包。只画自己固定图标的组件（如 Progress、Steps、Modal）不包含它们。

## 禁止事项

- 为了搭界面而导入 `antd`、`@ant-design/*`、`dayjs`：需要的都由 `vellum-ui` 导出。Lucide 图标传给 `icon` 属性或 Icon，不单独渲染（[图标](#图标名称或组件)）。
- 给组件传 `style` 或 `className`，或者在组件外面包只为了加样式的元素。
- 重新实现组件库已有的组件（列表行、徽标、空状态、表格、对话框）。
- 把颜色、字号、间距、圆角、阴影、时长写成字面量。
- 同一个含义用两种样式（一个状态这里用 Pill，那里用彩色文字）。
- 一个区域中放多个主按钮。
- 为可恢复的操作弹确认框。
- 显示原始异常文本。
- 按 antd 的属性写（`type="primary"`、`danger`、`htmlType`、`mode="multiple"`、dayjs 值等）：见[如果你熟悉 Ant Design](conventions.md#如果你熟悉-ant-design)。

## 提交前检查

- [ ] 应用有一个带 Nav 的 AppShell；没有自己写的框架与导航。
- [ ] 页面的根元素是 Page（全屏界面是贴边的 SplitView）；没有自己写的标题行、工具栏、分栏。
- [ ] 没有新增 CSS；如果有，只是业务特有的视觉，并且符合[自定义样式](custom-styles.md)。
- [ ] 每个会加载的区域都有加载、空、错误状态，而且都不闪。
- [ ] 提交按钮显示 `loading`；禁用的操作说明原因（`disabledReason`）。
- [ ] 可恢复的操作提供「撤销」；不可恢复的操作用 `useConfirmDanger`。
- [ ] 图标按钮有 `label`；没有可见标签的控件有 `aria-label`；表格有 `aria-label`。
- [ ] 编号用 `mono`，金额是十进制字符串并用 `numeric`，时间用 `as="time"`。
- [ ] 没有残留 antd 的写法（[接口约定](conventions.md)）；类型检查通过。
- [ ] 在浅色与深色模式下看过效果。

## 页面配方

`vellum-ui/examples/recipes/` 中的每个配方都是完整页面，仅从 `vellum-ui`、`vellum-ui/charts`、`vellum-ui/ai` 与 `react` 导入（场景配方另外引入自己的 CSS Module）。数据在本地模拟，并包含错误状态，无需后端即可运行。建议先读入门配方，进阶配方是它们的组合，场景配方展示有自己外观的完整产品。

**入门**：一种页面、一种做法。

| 配方 | 展示的内容 |
| --- | --- |
| [SignIn](../recipes/SignIn.md) | `width="form"` 的 Center、Panel 中的 Form、带 `loading` 的提交按钮、登录失败时的 Alert |
| [GettingStarted](../recipes/GettingStarted.md) | 窄 Page、显示设置进度的 Progress、带各自操作的 ListItem、Grid 中的 Panel |
| [Notifications](../recipes/Notifications.md) | 带 CountBadge 的 Segmented 筛选、按日期分组的 ListItem、悬停时出现的操作、EmptyState |
| [DetailPage](../recipes/DetailPage.md) | 标题与操作（含「更多」菜单）、Descriptions、量表、各自加载的 Tabs；撤销与危险确认 |
| [MasterDetail](../recipes/MasterDetail.md) | 可搜索的 ListItem 列表与 SplitView；右侧的未选择、加载、空、错误状态 |
| [SettingsPage](../recipes/SettingsPage.md) | SettingRow 中的 Switch（乐观更新，失败回滚）、用按钮保存的 InputNumber 与 Select；危险操作区 |
| [FormDialog](../recipes/FormDialog.md) | 带 Form 的 Modal：校验规则、异步校验、日期；`okLoading` 与成功消息 |
| [Dashboard](../recipes/Dashboard.md) | Grid 中的 Statistic 指标卡、LineChart、BarChart、DonutChart、SegmentedBar，各自有加载与错误状态 |

**进阶**：多种做法配合使用。

| 配方 | 展示的内容 |
| --- | --- |
| [AppFrame](../recipes/AppFrame.md) | 带 Nav 的 AppShell、Breadcrumb、可切换明暗的账户 Dropdown、Mod+K 打开的 CommandPalette |
| [MediaLibrary](../recipes/MediaLibrary.md) | 可多选的 ImageGrid 与 SelectionBar、Lightbox、详情 Drawer、模拟上传；加载与空状态 |
| [ListPage](../recipes/ListPage.md) | Page、带搜索、筛选、服务端排序、分页、多选与批量操作的 DataTable；加载、空、错误状态 |
| [ChatPage](../recipes/ChatPage.md) | MessageList、Message、MessageActions、PromptInput、PromptSuggestions，以及以 Markdown 流式出现的回复 |

**场景**：不同领域的完整产品界面，各有自己的外观（组件配合基于设计令牌的 CSS Module）。

| 配方 | 展示的内容 |
| --- | --- |
| [WorkspaceHome](../recipes/WorkspaceHome.md) | 起始页：强调色调的问候区、快捷操作磁贴、带 `data-vl-state` 的项目卡片 |
| [KanbanBoard](../recipes/KanbanBoard.md) | 迭代看板：可横向滚动、带在制品上限的列，紧凑的标签卡片，键盘移动，卡片详情 Drawer |
| [ProductPage](../recipes/ProductPage.md) | 商品详情页：带 Lightbox 的大图库、大号标题与价格、颜色与尺码选择、购物车 Drawer、评价 |
| [OpsConsole](../recipes/OpsConsole.md) | 监控墙：等宽数字、带 Sparkline 的服务磁贴、实时的 LineChart 与 AreaChart、Heatmap、故障处理 |
| [CalendarWeek](../recipes/CalendarWeek.md) | 周日历：时间网格中并排的彩色日程、迷你月历、新建日程的 Modal |
| [DocsArticle](../recipes/DocsArticle.md) | 文档文章页：导航、适合阅读的行宽、Markdown 与 CodeBlock、「本页目录」 |
| [MobileWallet](../recipes/MobileWallet.md) | 手机应用：渐变的余额卡、圆形操作按钮、支出条、交易列表、带数字键盘的转账面板 |
