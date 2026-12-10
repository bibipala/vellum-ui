**English** | [简体中文](../../zh-CN/guides/skins.md)

# Skins

A skin is a material layer on top of the theme, such as liquid glass: the theme decides colors and sizes, the skin decides the material of the surfaces. This guide covers using the built-in liquid glass skin, where it refracts and where it falls back, the surface roles that skins restyle, and writing a skin of your own.

## Using a skin

Skins come from the entry `vellum-ui/skins`; pass one to ThemeProvider's `skin`. It combines with any theme, and both can change at runtime:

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

Without a skin the components keep their default look. A nested ThemeProvider inherits the skin; `skin={null}` turns it off in that part of the page, including the overlays opened from there. The skin's CSS is injected by ThemeProvider: there is no stylesheet to import.

## Liquid glass

`liquidGlassSkin` turns the surfaces that float above the content into clear glass: menus, popovers, the dropdowns of Select and DatePicker, messages, dialogs, drawers, neutral buttons, inputs, selection thumbs (including the sliding indicator of Nav) and switch knobs. They are barely blurred and lightly tinted, so the content behind stays visible; their rim bends the content just beyond the edge into the glass, and a highlight follows their shape and the light from the top left: a thin glint near the corner facing the light and a fainter one at the opposite corner, with no outline. Selections move like liquid: the leading edge of a sliding thumb arrives first and the trailing edge catches up, a switch knob stretches while pressed, and glass buttons grow slightly while pressed. Cards and the tracks of Segmented, radio buttons and Switch are translucent layers, and primary buttons keep their solid color, for contrast. The canvas stays clean, and corners are larger (`radius-lg` 16 px, `radius-xl` 20 px, `radius-2xl` 28 px).

| Environment | Floating surfaces, dialogs and controls | Cards and tracks |
| --- | --- | --- |
| Chromium: Chrome, Edge, WebView2 (Tauri on Windows), Electron | Liquid glass: clear, refraction at the edges, shaped highlight | Translucent |
| WebKit: Safari, WebKitGTK (Tauri on Linux), and Firefox | Frosted glass | Translucent |
| "Reduce transparency" turned on | Default backgrounds | Default backgrounds |

Other engines parse SVG filters in `backdrop-filter` but do not render them, so the refraction is switched on by engine, not by feature detection; there the glass falls back to frosted glass, a complete look rather than a broken one. In Chromium, each glass surface gets an SVG filter with a displacement map and a highlight map made for its size and radius; surfaces of the same size share one, a few unused ones are kept for overlays that open again, and a thumb that changes width while sliding keeps its filter until it settles.

Cards and tracks have no backdrop filter on purpose: in Chromium an element with a backdrop filter hides the page from the glass inside it, so a button in a card or a thumb in a track could no longer refract what is behind them. This also keeps scrolling cheap.

The glass shows the most over content with detail. To put the application on a backdrop of your own, such as a wallpaper, set the canvas token of both modes:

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

## Surface roles

Skins restyle the components through surface roles. Each surface element carries `data-vl-surface` with its role, and its CSS reads the role's tokens. The tokens are unset by default, and then every surface keeps its own default background and shadow.

| Role | Surfaces | Tokens |
| --- | --- | --- |
| `canvas` | AppShell, Box `surface="canvas"`, the page with `global.css` | `--vl-surface-canvas-bg` |
| `card` | Panel, SplitView `variant="panel"`, ChartContainer, Box `surface="surface"` and `"elevated"`, PromptInput | `--vl-surface-card-bg`, `-shadow`, `-backdrop` |
| `floating` | Popover, Dropdown, ContextMenu, messages, the dropdowns of Select, DatePicker and Cascader | `--vl-surface-floating-bg`, `-shadow`, `-backdrop` |
| `dialog` | Modal, Drawer, the sidebar of a narrow AppShell | `--vl-surface-dialog-bg`, `-shadow`, `-backdrop` |
| `control` | Button `variant="default"` and IconButton `variant="soft"`, except with `tone="danger"` | `--vl-surface-control-bg`, `-hover-bg`, `-active-bg`, `-shadow`, `-backdrop`, `-press-scale` |
| `prominent` | Button `variant="primary"`, IconButton `variant="accent"`, the solid buttons inside pickers | `--vl-surface-prominent-shadow`, `-active-shadow`, `-backdrop`, `-press-scale` |
| `field` | Input, InputNumber, Select, TreeSelect, Cascader, AutoComplete, DatePicker, TimePicker, the trigger of ColorPicker | `--vl-surface-field-bg`, `-hover-bg`, `-focus-bg`, `-shadow`, `-backdrop` |
| `track` | Segmented, Radio.Group with buttons, Switch | `--vl-surface-track-bg`, `-shadow`, `-backdrop` |
| `thumb` | The sliding thumb of Segmented, the sliding indicator of Nav, the checked Radio.Button | `--vl-surface-thumb-bg`, `-shadow`, `-backdrop`, `-lead-duration`, `-lead-ease`, `-trail-duration`, `-trail-ease` |
| `knob` | The handle of Switch and of Slider | `--vl-surface-knob-bg`, `-shadow`, `-backdrop`, `-press-stretch` |

`bg` is a `background` value; for cards and overlays it may be a gradient, for controls it must be a color. `hover-bg`, `active-bg` and `focus-bg` are the backgrounds on hover, on press and with focus, so that a translucent control stays translucent in every state. `shadow` is a `box-shadow` (`active-shadow` while pressed) and `backdrop` a `backdrop-filter`. Disabled controls and fields with an error or a warning keep their own colors. A `prominent` control keeps the solid color of its tone, so that its text keeps its contrast. A `thumb` sits behind text and stays dark in dark mode; a `knob` is always light. The motion tokens default to the look without a skin: `press-scale` is the scale while pressed (`1`), `press-stretch` how much a knob widens while pressed (`0px`), and the `lead` and `trail` timings drive the edge of a sliding thumb that is ahead and the edge behind (both the smooth spring); a faster lead and a slower trail make the thumb stretch while it slides. Tooltips are an inverted surface and have no role.

## Writing a skin

A skin is a `SkinDefinition` object:

- `id`, written to `data-vl-skin`. The ID `none` is reserved.
- `tokens`, and `light` / `dark` for one color mode: token names without the `--vl-` prefix. They apply on top of the theme, including its own `tokens`; radii also reach the Ant Design-based components.
- `css`, injected into the cascade layer `vellum-skin` and scoped to the part of the page that uses the skin.
- `setup`, a browser runtime started by the first ThemeProvider that uses the skin; the function it returns runs when the last one unmounts.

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

Keep these in mind:

- **Tokens do the work.** The components' styles are not in a cascade layer, so the skin's CSS cannot override their declarations. It can set custom properties, such as surface tokens on `[data-vl-surface]` elements, and properties the components do not declare. If a skin needs more, the library needs a new extension point; do not target class names, which change between versions.
- **Selectors are scoped.** The CSS applies inside the element that carries `data-vl-skin` (`<html>` for the root ThemeProvider) and stops at nested ThemeProviders with another skin or none. Selectors match descendants; use `:scope` for the element itself, such as an overlay of a nested ThemeProvider.
- **Fall back gracefully.** An effect that only one engine renders needs a complete look elsewhere, and translucent surfaces need an opaque one for `prefers-reduced-transparency: reduce`. Motion follows [Motion](motion.md) as in the default look.
