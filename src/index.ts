/**
 * vellum-ui —— 基于 Ant Design 的 React 组件库：设计令牌、运行时主题与内置交互规范。
 *
 * antd 只作为内部实现：使用方从本包导入组件，不直接导入 antd。
 *
 * 这是核心入口（`vellum-ui`）：图表与 AI 组件在各自的入口 `vellum-ui/charts`（src/charts.ts）与 `vellum-ui/ai`
 * （src/ai.ts），它们的依赖 echarts 与 @ant-design/x-markdown 是可选的 peer 依赖；皮肤在 `vellum-ui/skins`
 * （src/skins.ts）。本入口的模块图（含按需加载）不得引用 src/components/charts、src/components/ai 与 src/skins 中的
 * 模块（test/boundary.test.ts 检查）。
 */

export {
  AppShell,
  type AppShellComponent,
  type AppShellProps,
  type AppShellToggleProps,
} from './components/AppShell.tsx'
export {
  Button,
  type ButtonProps,
  type ControlSize,
  Heading,
  type HeadingProps,
} from './components/basic.tsx'
export { CodeBlock, type CodeBlockProps } from './components/CodeBlock.tsx'
export {
  CommandPalette,
  type CommandPaletteItem,
  type CommandPaletteProps,
} from './components/CommandPalette.tsx'
export {
  ContextMenu,
  type ContextMenuAction,
  type ContextMenuDivider,
  type ContextMenuItem,
  type ContextMenuProps,
} from './components/ContextMenu.tsx'
export { CopyButton, type CopyButtonProps } from './components/CopyButton.tsx'
export {
  Checkbox,
  type CheckboxComponent,
  type CheckboxGroupProps,
  type CheckboxProps,
  type ChoiceOption,
  Radio,
  type RadioComponent,
  type RadioGroupProps,
  type RadioProps,
  Segmented,
  type SegmentedOption,
  type SegmentedProps,
  Switch,
  type SwitchProps,
} from './components/choice.tsx'
export { type CommandMatchable, matchCommands } from './components/commandMatch.ts'
export {
  DataTable,
  type DataTableColumn,
  type DataTableColumnState,
  type DataTableHandle,
  type DataTablePin,
  type DataTableProps,
  type DataTableSort,
  type DataTableSortDirection,
} from './components/data-table/DataTable.tsx'
export {
  DatePicker,
  type DatePickerComponent,
  type DatePickerProps,
  type RangePickerProps,
  TimePicker,
  type TimePickerComponent,
  type TimePickerProps,
  type TimeRangePickerProps,
} from './components/date.tsx'
export {
  Alert,
  type AlertProps,
  Descriptions,
  type DescriptionsItem,
  type DescriptionsProps,
  Divider,
  type DividerProps,
  Skeleton,
  type SkeletonProps,
  Tabs,
  type TabsItem,
  type TabsProps,
  Timeline,
  type TimelineItem,
  type TimelineProps,
} from './components/display.tsx'
export {
  Avatar,
  type AvatarProps,
  IconButton,
  type IconButtonProps,
  LinkButton,
  type LinkButtonProps,
  Pill,
  type PillProps,
  type PillTone,
} from './components/Extras.tsx'
export {
  type ConfirmDangerOptions,
  EmptyState,
  type EmptyStateProps,
  ErrorState,
  type ErrorStateProps,
  Loading,
  type LoadingProps,
  PageSkeleton,
  type PageSkeletonProps,
  useConfirmDanger,
} from './components/feedback.tsx'
export {
  SegmentedBar,
  type SegmentedBarItem,
  type SegmentedBarProps,
} from './components/figures/SegmentedBar.tsx'
export { Sparkline, type SparklineProps } from './components/figures/Sparkline.tsx'
export {
  Statistic,
  type StatisticDelta,
  type StatisticProps,
} from './components/figures/Statistic.tsx'
export {
  FilePreview,
  type FilePreviewComponent,
  type FilePreviewInlineProps,
  type FilePreviewItem,
  type FilePreviewProps,
} from './components/file-preview/FilePreview.tsx'
export {
  type FieldName,
  Form,
  type FormComponent,
  type FormFieldData,
  type FormFieldError,
  type FormFinishFailedInfo,
  type FormInstance,
  type FormItemProps,
  type FormListField,
  type FormListOperations,
  type FormListProps,
  type FormProps,
  type FormRule,
  type FormValues,
} from './components/form.tsx'
export type { ChartColorSlot, ValueFormat } from './components/format.ts'
export type { IconComponent, IconComponentProps } from './components/glyph.tsx'
export { Icon, type IconProps } from './components/Icon.tsx'
export {
  Image,
  type ImagePreviewOptions,
  type ImageProps,
} from './components/Image.tsx'
export { ImageGrid, type ImageGridItem, type ImageGridProps } from './components/ImageGrid.tsx'
export {
  InlineEdit,
  type InlineEditOption,
  type InlineEditProps,
  type InlineEditType,
} from './components/InlineEdit.tsx'
export { type IconName, iconNames, isIconName } from './components/iconNames.ts'
export {
  Input,
  type InputComponent,
  type InputFocusOptions,
  InputNumber,
  type InputNumberProps,
  type InputNumberRef,
  type InputPasswordProps,
  type InputProps,
  type InputRef,
  type InputSearchInfo,
  type InputSearchProps,
  type InputTextAreaProps,
  type TextAreaRef,
} from './components/input.tsx'
export {
  CountBadge,
  type CountBadgeProps,
  ListItem,
  type ListItemProps,
  SettingRow,
  type SettingRowProps,
  StatusDot,
  type StatusDotProps,
} from './components/items.tsx'
export { Kbd, type KbdProps } from './components/Kbd.tsx'
export type { KeyPlatform } from './components/keys.ts'
export { Lightbox, type LightboxItem, type LightboxProps } from './components/Lightbox.tsx'
export {
  type Align,
  type BaseProps,
  Box,
  type BoxProps,
  Center,
  type CenterProps,
  Grid,
  type GridComponent,
  type GridItemProps,
  type GridProps,
  Inline,
  type InlineProps,
  type Justify,
  Spacer,
  type SpaceStep,
  Stack,
  type StackProps,
} from './components/layout.tsx'
export {
  App,
  type AppProps,
  type CloseMessage,
  type MessageApi,
  type MessageConfig,
  type MessageOptions,
  type ShowMessage,
  type UndoableMessageOptions,
  useMessage,
} from './components/message.tsx'
export { Nav, type NavGroup, type NavItem, type NavProps } from './components/Nav.tsx'
export {
  Breadcrumb,
  type BreadcrumbItem,
  type BreadcrumbProps,
  Steps,
  type StepsItem,
  type StepsProps,
} from './components/navigation.tsx'
export {
  Drawer,
  type DrawerProps,
  Dropdown,
  type DropdownMenu,
  type DropdownMenuAction,
  type DropdownMenuDivider,
  type DropdownMenuItem,
  type DropdownProps,
  Modal,
  type ModalProps,
  Popconfirm,
  type PopconfirmProps,
  Popover,
  type PopoverPlacement,
  type PopoverProps,
  Tooltip,
  type TooltipProps,
} from './components/overlays.tsx'
export { Progress, type ProgressProps } from './components/Progress.tsx'
export {
  Page,
  type PageBack,
  PageHeader,
  type PageHeaderProps,
  type PageProps,
  Panel,
  type PanelProps,
  Section,
  type SectionProps,
  SplitView,
  type SplitViewProps,
  Toolbar,
  type ToolbarProps,
} from './components/patterns.tsx'
export {
  AutoComplete,
  type AutoCompleteOption,
  type AutoCompleteProps,
  Cascader,
  type CascaderOption,
  type CascaderProps,
  ColorPicker,
  type ColorPickerProps,
  type ColorPreset,
  Slider,
  type SliderProps,
} from './components/pickers.tsx'
export { SelectionBar, type SelectionBarProps } from './components/SelectionBar.tsx'
export { Splitter, type SplitterProps } from './components/Splitter.tsx'
export {
  type FieldAttributes,
  Select,
  type SelectOption,
  type SelectOptionGroup,
  type SelectProps,
  type SelectRef,
  type SelectValue,
  TreeSelect,
  type TreeSelectOption,
  type TreeSelectProps,
} from './components/select.tsx'
export { Text, type TextProps } from './components/Text.tsx'
export {
  Pagination,
  type PaginationProps,
  Tree,
  type TreeDataNode,
  type TreeDropInfo,
  type TreeProps,
} from './components/treePagination.tsx'
export {
  Upload,
  type UploadChangeInfo,
  type UploadComponent,
  type UploadDropzoneProps,
  type UploadFile,
  type UploadFileStatus,
  type UploadProps,
  type UploadRejectReason,
  type UploadRequestOptions,
} from './components/upload.tsx'
export { type DelayedPendingOptions, useDelayedPending } from './components/useDelayedPending.ts'
export {
  HotkeysProvider,
  type HotkeysProviderProps,
  type RegisteredHotkey,
  type UseHotkeysOptions,
  useHotkeys,
  useRegisteredHotkeys,
} from './components/useHotkeys.tsx'
export {
  VirtualList,
  type VirtualListHandle,
  type VirtualListProps,
} from './components/VirtualList.tsx'
export type {
  ComponentDoc,
  ComponentDocsJson,
  ComponentExampleDoc,
  ComponentMemberDoc,
  ComponentModeDoc,
  ComponentPropDoc,
  ComponentTypeDoc,
  DocLanguage,
  DocText,
} from './docs.ts'
export {
  builtinMessages,
  enUS,
  formatMessage,
  type LocaleName,
  type MessageKey,
  type Messages,
  useT,
  zhCN,
} from './i18n/index.ts'
export {
  CSS_VAR_PREFIX,
  type CssVars,
  compileTheme,
  cssVar,
  extendTheme,
  resolveTheme,
  type Theme,
  type ThemeOverrides,
  toCssText,
} from './theme/compile.ts'
export type { SkinDefinition } from './theme/skin.ts'
export {
  LocaleProvider,
  type LocaleProviderProps,
  type ThemeContextValue,
  ThemeProvider,
  type ThemeProviderProps,
  useTheme,
} from './theme/ThemeProvider.tsx'
export {
  type ColorModePreference,
  defaultTheme,
  type ThemeDefinition,
} from './themes/index.ts'
export { componentTokens } from './tokens/component.ts'
export {
  contrastRatio,
  formatOklch,
  type Oklch,
  oklch,
  relativeLuminance,
  toHex,
} from './tokens/oklch.ts'
export * as primitives from './tokens/primitive.ts'
export {
  CHART_CATEGORICAL_COUNT,
  CHART_RAMP_STEPS,
  type ChartColors,
  type ColorMode,
  defaultScale,
  defaultSpring,
  defaultSpringBounce,
  fontStacks,
  type SemanticColors,
  type SemanticScale,
  type ToneColors,
} from './tokens/semantic.ts'
export { type MotionSpring, type SpringEasing, springEasing } from './tokens/spring.ts'
export { type ViewerStage, viewerStages, viewerStageTokens } from './tokens/viewer-stage.ts'
