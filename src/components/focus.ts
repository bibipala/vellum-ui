/** 焦点候选元素；禁用、隐藏与 tabindex 的有效性在运行时判断，不能只靠选择器。 */
export const FOCUS_CANDIDATE = [
  'a[href]',
  'area[href]',
  'button',
  'input',
  'select',
  'textarea',
  'iframe',
  'audio[controls]',
  'video[controls]',
  'details > summary:first-of-type',
  '[tabindex]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[contenteditable="plaintext-only"]',
].join(',')

/** 有布局盒仍可能被 visibility 隐藏；不以 aria-hidden 排除（aria-hidden 不阻止键盘 Tab 聚焦）。 */
export function isVisible(el: HTMLElement): boolean {
  const visibility = getComputedStyle(el).visibility
  return (
    visibility !== 'hidden' &&
    visibility !== 'collapse' &&
    !el.closest('[inert], [hidden]') &&
    el.getClientRects().length > 0
  )
}

/** 同名 radio 组里按 Tab 只能到达已选中的那一项，都没有选中时到达第一个可用的那一项。 */
function isTabbableRadio(el: HTMLInputElement): boolean {
  if (!el.name || el.checked) return true
  const root = el.form ?? el.getRootNode()
  if (!(root instanceof Document || root instanceof ShadowRoot || root instanceof HTMLElement))
    return true
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(el.name)
      : el.name.replace(/["\\]/g, '\\$&')
  const group = [
    ...root.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${escaped}"]`),
  ].filter((r) => r.form === el.form && !r.matches(':disabled') && r.tabIndex >= 0 && isVisible(r))
  const checked = group.find((r) => r.checked)
  if (checked) return checked === el
  return group[0] === el
}

/** 可按 Tab 到达的候选元素；:disabled 同时处理 disabled fieldset（保留首个 legend 的例外）。 */
export function isTabbable(el: HTMLElement): boolean {
  if (
    !el.matches(FOCUS_CANDIDATE) ||
    el.matches(':disabled, input[type="hidden"]') ||
    !(
      el.tabIndex >= 0 ||
      (!el.hasAttribute('tabindex') && el.isContentEditable && !el.parentElement?.isContentEditable)
    ) ||
    !isVisible(el)
  ) {
    return false
  }
  if (el instanceof HTMLInputElement && el.type === 'radio') return isTabbableRadio(el)
  return true
}
