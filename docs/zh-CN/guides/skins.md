[English](../../en-US/guides/skins.md) | **简体中文**

# 皮肤

皮肤是叠加在主题之上的材质层，如液态玻璃：主题决定颜色与尺寸，皮肤决定表面的材质。本指南说明内置的液态玻璃皮肤怎么用、在哪里折射、在哪里退化，皮肤改写的表面角色，以及怎样编写自己的皮肤。

## 使用皮肤

皮肤从入口 `vellum-ui/skins` 导入，传给 ThemeProvider 的 `skin`。它可以与任何主题组合，两者都能在运行时切换：

```tsx
import { ThemeProvider } from 'vellum-ui'
import { liquidGlassSkin } from 'vellum-ui/skins'

export function Root() {
  return (
    <ThemeProvider theme={brandTheme} skin={liquidGlassSkin} defaultColorMode="system">
      <App />
    </ThemeProvider>
  )
}
```

不设皮肤时组件保持默认外观。嵌套的 ThemeProvider 继承皮肤；`skin={null}` 在这一部分页面中关闭皮肤，从这里打开的弹层也一样。皮肤的 CSS 由 ThemeProvider 注入，不需要导入样式表。

## 液态玻璃

`liquidGlassSkin` 把浮在内容之上的表面做成通透的玻璃：菜单、气泡卡片、Select 与 DatePicker 的下拉面板、消息条、对话框、抽屉、中性按钮、输入框、选中块（包括 Nav 的滑动选中块）与开关圆点。它们几乎不模糊、底色很淡，背后的内容清楚可见；边沿把边缘之外的内容折射进玻璃，高光随形状和左上方的光线变化：朝向光源的一角附近有一道很细的亮光，对角有一道更弱的反光，没有描边。选中的切换像液体：滑动的选中块前沿先到、后沿跟上，开关圆点按住时拉宽，玻璃按钮按下时轻微放大。卡片以及 Segmented、按钮式单选、Switch 的轨道是半透明的层；主按钮为了文字对比度保持实心色。画布保持干净，圆角更大（`radius-lg` 16px、`radius-xl` 20px、`radius-2xl` 28px）。

| 环境 | 浮层、对话框与控件 | 卡片与轨道 |
| --- | --- | --- |
| Chromium：Chrome、Edge、WebView2（Windows 上的 Tauri）、Electron | 液态玻璃：通透、边缘折射、随形状的高光 | 半透明 |
| WebKit：Safari、WebKitGTK（Linux 上的 Tauri），以及 Firefox | 毛玻璃 | 半透明 |
| 开启了“减少透明度” | 默认底色 | 默认底色 |

其他引擎能解析 `backdrop-filter` 中的 SVG 滤镜，却不渲染它，所以折射按引擎开启，不按特性检测；在那里玻璃退回毛玻璃，外观是完整的，不是坏掉的样子。在 Chromium 中，每个玻璃表面按自己的尺寸与圆角得到一个带位移图和高光图的 SVG 滤镜；同样尺寸的表面共用一个，少量不再使用的滤镜保留下来供弹层再次打开，滑动中改变宽度的选中块先沿用原来的滤镜，停下来再换。

卡片与轨道特意不加背景滤镜：在 Chromium 中，带背景滤镜的元素会挡住它里面的玻璃看到页面，卡片里的按钮、轨道里的选中块就不能再折射背后的内容。这也让滚动的开销很小。

玻璃在有细节的内容上最明显。要把应用放在自己的背景上（如壁纸），设置两种模式的画布令牌：

```tsx
import type { SkinDefinition } from 'vellum-ui'
import { liquidGlassSkin } from 'vellum-ui/skins'

const canvas = 'url(/wallpaper.jpg) center / cover, var(--vl-color-bg-canvas)'

export const wallpaperGlass: SkinDefinition = {
  ...liquidGlassSkin,
  light: { ...liquidGlassSkin.light, 'surface-canvas-bg': canvas },
  dark: { ...liquidGlassSkin.dark, 'surface-canvas-bg': canvas },
}
```

## 表面角色

皮肤通过表面角色改写组件。每个表面元素带着 `data-vl-surface`（取值是它的角色），它的 CSS 读取该角色的令牌。这些令牌默认不设置，这时每个表面保持自己默认的底色与阴影。

| 角色 | 表面 | 令牌 |
| --- | --- | --- |
| `canvas` | AppShell、Box `surface="canvas"`、使用 `global.css` 的页面 | `--vl-surface-canvas-bg` |
| `card` | Panel、SplitView `variant="panel"`、ChartContainer、Box `surface="surface"` 与 `"elevated"`、PromptInput | `--vl-surface-card-bg`、`-shadow`、`-backdrop` |
| `floating` | Popover、Dropdown、ContextMenu、消息条、Select、DatePicker 与 Cascader 的下拉面板 | `--vl-surface-floating-bg`、`-shadow`、`-backdrop` |
| `dialog` | Modal、Drawer、窄布局 AppShell 的侧栏 | `--vl-surface-dialog-bg`、`-shadow`、`-backdrop` |
| `control` | Button `variant="default"` 与 IconButton `variant="soft"`，`tone="danger"` 的除外 | `--vl-surface-control-bg`、`-hover-bg`、`-active-bg`、`-shadow`、`-backdrop`、`-press-scale` |
| `prominent` | Button `variant="primary"`、IconButton `variant="accent"`、选择面板中的实心按钮 | `--vl-surface-prominent-shadow`、`-active-shadow`、`-backdrop`、`-press-scale` |
| `field` | Input、InputNumber、Select、TreeSelect、Cascader、AutoComplete、DatePicker、TimePicker、ColorPicker 的触发块 | `--vl-surface-field-bg`、`-hover-bg`、`-focus-bg`、`-shadow`、`-backdrop` |
| `track` | Segmented、按钮式 Radio.Group、Switch | `--vl-surface-track-bg`、`-shadow`、`-backdrop` |
| `thumb` | Segmented 的滑动选中块、Nav 的滑动选中块、选中的 Radio.Button | `--vl-surface-thumb-bg`、`-shadow`、`-backdrop`、`-lead-duration`、`-lead-ease`、`-trail-duration`、`-trail-ease` |
| `knob` | Switch 与 Slider 的手柄 | `--vl-surface-knob-bg`、`-shadow`、`-backdrop`、`-press-stretch` |

`bg` 是 `background` 的取值；卡片与弹层可以用渐变，控件只能用颜色。`hover-bg`、`active-bg`、`focus-bg` 是悬停、按下、聚焦时的底色，半透明的控件在每种状态下都保持半透明。`shadow` 是 `box-shadow`（按下时为 `active-shadow`），`backdrop` 是 `backdrop-filter`。禁用的控件、错误与警告状态的输入框保持自己的颜色。`prominent` 控件保持色调本身的实心色，文字对比度不变。`thumb` 压在文字下面，深色模式下保持深色；`knob` 始终是亮的。运动令牌的默认值就是不设皮肤时的样子：`press-scale` 是按下时的缩放（`1`），`press-stretch` 是开关圆点按下时拉宽多少（`0px`），`lead` 与 `trail` 的时长和缓动驱动滑动选中块前方与后方的边缘（都是平滑弹簧）；前沿更快、后沿更慢时，选中块滑动中会拉长。提示是反色表面，没有角色。

## 编写皮肤

皮肤是一个 `SkinDefinition` 对象：

- `id`：写到 `data-vl-skin` 上。ID `none` 是保留的。
- `tokens`，以及只用于一种明暗模式的 `light` / `dark`：令牌名不含 `--vl-` 前缀。它们叠加在主题之上，包括主题自己的 `tokens`；圆角也会传给基于 Ant Design 的组件。
- `css`：注入级联层 `vellum-skin`，限定在使用该皮肤的那部分页面中。
- `setup`：浏览器中的运行时，由第一个使用该皮肤的 ThemeProvider 启动；它返回的函数在最后一个卸载时运行。

```tsx
import type { SkinDefinition } from 'vellum-ui'

export const softSkin: SkinDefinition = {
  id: 'soft',
  tokens: { 'radius-xl': '24px' },
  light: {
    'surface-card-bg': 'oklch(100% 0 0 / 0.7)',
    'surface-card-backdrop': 'blur(16px)',
  },
  dark: {
    'surface-card-bg': 'oklch(26% 0.01 263 / 0.7)',
    'surface-card-backdrop': 'blur(16px)',
  },
}
```

注意以下几点：

- **靠令牌生效。** 组件的样式不在级联层里，皮肤的 CSS 改不了它们的声明。它能设置自定义属性（如在 `[data-vl-surface]` 元素上设置表面令牌），以及组件没有声明的属性。皮肤需要更多时，要由组件库补充扩展点；不要选择类名，类名在不同版本之间会变。
- **选择器有作用域。** CSS 作用于带 `data-vl-skin` 的元素之内（根 ThemeProvider 为 `<html>`），到换成其他皮肤或关闭皮肤的嵌套 ThemeProvider 为止。选择器匹配后代；该元素自身（如嵌套 ThemeProvider 的弹层）用 `:scope` 选中。
- **平稳退化。** 只有一种引擎能渲染的效果，在其他引擎上要有完整的外观；半透明的表面要在 `prefers-reduced-transparency: reduce` 时不透明。动效与默认外观一样遵循[动效](motion.md)。
