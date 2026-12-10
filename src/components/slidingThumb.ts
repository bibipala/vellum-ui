/**
 * 滑动选中块（Segmented 的滑块、Nav 的选中浅底）的几何写入（组件库内部使用，不从入口导出）。
 *
 * 位置与尺寸写成元素上注册过的长度自定义属性（各组件 CSS Modules 里的 `@property`），沿滑动方向的起止两条边各是一个
 * 属性，CSS 由它们算出 transform 与尺寸、分别过渡。目标移动时在元素上写 `data-vl-direction`：`forward` 表示朝坐标变大
 * 的方向移动，`backward` 相反。CSS 据此决定哪条边领先（向前时终边领先、起边跟随），两条边的时长与缓动读取 thumb 角色的
 * 变量（见 src/theme/surfaces.ts），未设置时都是默认弹簧，与整体平移加尺寸过渡完全相同。
 */

/** 沿滑动方向的两条边对应的自定义属性名：起边（坐标小的一侧）与终边。 */
export interface ThumbAxis {
  readonly start: string
  readonly end: string
}

/**
 * 把滑块放到 `geometry`（自定义属性名 → 像素）描述的位置。`instant` 为真时不过渡（第一次就位、布局或尺寸变化）：
 * 先关掉过渡、写入并让样式生效，再恢复过渡。
 */
export function placeThumb(
  el: HTMLElement,
  axis: ThumbAxis,
  geometry: Readonly<Record<string, number>>,
  instant: boolean,
): void {
  // 方向按中点比较（两条边之和）：与上一次写入的目标比，中点没动（只是尺寸变化）时保留原来的方向
  const from =
    Number.parseFloat(el.style.getPropertyValue(axis.start)) +
    Number.parseFloat(el.style.getPropertyValue(axis.end))
  const to = (geometry[axis.start] ?? 0) + (geometry[axis.end] ?? 0)
  if (Number.isFinite(from) && to !== from)
    el.dataset.vlDirection = to > from ? 'forward' : 'backward'
  if (instant) el.style.transition = 'none'
  for (const [name, value] of Object.entries(geometry)) el.style.setProperty(name, `${value}px`)
  if (instant) {
    // 让「不过渡」的位置先生效，再恢复过渡
    void el.offsetWidth
    el.style.transition = ''
  }
}
