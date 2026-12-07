/**
 * Curated accent color presets for the documentation site's appearance menu. Each preset extends `defaultTheme`
 * with OKLCH accent tokens calibrated for at least 4.5:1 text and fill contrast in both light and dark modes.
 */
import {
  defaultTheme,
  extendTheme,
  type IconComponent,
  type IconComponentProps,
  type Oklch,
  oklch,
  type ThemeDefinition,
  toHex,
} from 'vellum-ui'

export const ACCENT_IDS = ['blue', 'violet', 'emerald', 'amber', 'rose'] as const
export type AccentId = (typeof ACCENT_IDS)[number]

export interface AccentPreset {
  readonly id: AccentId
  readonly label: Readonly<{ readonly en: string; readonly zh: string }>
  readonly theme: ThemeDefinition
  readonly icon: IconComponent
}

const VIOLET_LIGHT = {
  accent: oklch(0.55, 0.21, 290),
  accentFill: oklch(0.55, 0.21, 290),
  accentText: oklch(0.5, 0.2, 290),
}
const VIOLET_DARK = {
  accent: oklch(0.68, 0.18, 290),
  accentFill: oklch(0.55, 0.19, 290),
  accentText: oklch(0.78, 0.14, 290),
}

const EMERALD_LIGHT = {
  accent: oklch(0.55, 0.15, 162),
  accentFill: oklch(0.53, 0.15, 162),
  accentText: oklch(0.49, 0.14, 162),
}
const EMERALD_DARK = {
  accent: oklch(0.68, 0.14, 162),
  accentFill: oklch(0.53, 0.14, 162),
  accentText: oklch(0.78, 0.12, 162),
}

const AMBER_LIGHT = {
  accent: oklch(0.57, 0.18, 38),
  accentFill: oklch(0.55, 0.18, 38),
  accentText: oklch(0.52, 0.17, 38),
}
const AMBER_DARK = {
  accent: oklch(0.7, 0.16, 38),
  accentFill: oklch(0.56, 0.17, 38),
  accentText: oklch(0.78, 0.13, 38),
}

const ROSE_LIGHT = {
  accent: oklch(0.56, 0.21, 10),
  accentFill: oklch(0.55, 0.21, 10),
  accentText: oklch(0.51, 0.2, 10),
}
const ROSE_DARK = {
  accent: oklch(0.68, 0.18, 10),
  accentFill: oklch(0.56, 0.19, 10),
  accentText: oklch(0.78, 0.14, 10),
}

function Swatch({ fill, size = 16, ...rest }: IconComponentProps & { readonly fill: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden={rest['aria-hidden']}
      aria-label={rest['aria-label']}
      role={rest.role}
      data-testid={rest['data-testid']}
    >
      <circle cx="12" cy="12" r="7" fill={fill} />
    </svg>
  )
}

const BLUE_HEX = toHex(defaultTheme.light.accent)
const VIOLET_HEX = toHex(VIOLET_LIGHT.accent)
const EMERALD_HEX = toHex(EMERALD_LIGHT.accent)
const AMBER_HEX = toHex(AMBER_LIGHT.accent)
const ROSE_HEX = toHex(ROSE_LIGHT.accent)

function BlueSwatch(props: IconComponentProps) {
  return <Swatch {...props} fill={BLUE_HEX} />
}
function VioletSwatch(props: IconComponentProps) {
  return <Swatch {...props} fill={VIOLET_HEX} />
}
function EmeraldSwatch(props: IconComponentProps) {
  return <Swatch {...props} fill={EMERALD_HEX} />
}
function AmberSwatch(props: IconComponentProps) {
  return <Swatch {...props} fill={AMBER_HEX} />
}
function RoseSwatch(props: IconComponentProps) {
  return <Swatch {...props} fill={ROSE_HEX} />
}

function preset(
  id: Exclude<AccentId, 'blue'>,
  label: { readonly en: string; readonly zh: string },
  light: { readonly accent: Oklch; readonly accentFill: Oklch; readonly accentText: Oklch },
  dark: { readonly accent: Oklch; readonly accentFill: Oklch; readonly accentText: Oklch },
  icon: IconComponent,
): AccentPreset {
  return {
    id,
    label,
    theme: extendTheme(defaultTheme, { id, light, dark }),
    icon,
  }
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: 'blue',
    label: { en: 'Blue', zh: '晴蓝' },
    theme: defaultTheme,
    icon: BlueSwatch,
  },
  preset('violet', { en: 'Violet', zh: '鸢尾' }, VIOLET_LIGHT, VIOLET_DARK, VioletSwatch),
  preset('emerald', { en: 'Emerald', zh: '青翠' }, EMERALD_LIGHT, EMERALD_DARK, EmeraldSwatch),
  preset('amber', { en: 'Amber', zh: '琥珀' }, AMBER_LIGHT, AMBER_DARK, AmberSwatch),
  preset('rose', { en: 'Rose', zh: '绯红' }, ROSE_LIGHT, ROSE_DARK, RoseSwatch),
]

export function themeOf(accent: AccentId): ThemeDefinition {
  return ACCENT_PRESETS.find((p) => p.id === accent)?.theme ?? defaultTheme
}
