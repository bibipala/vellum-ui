/**
 * 组件库内部的紧凑空状态：antd 组件（下拉选项、表格）没有数据时的占位，由 ThemeProvider 的 renderEmpty 提供。
 * 独立成小模块以便 ThemeProvider 不经由 basic.tsx 静态引入 Button、overlays 与整张图标表。
 * 不从入口导出，对外用 EmptyState。
 */
import { useT } from '../i18n/index.ts'
import styles from './builtin-empty.module.css'
import { EmptyArt } from './EmptyArt.tsx'

export function BuiltinEmpty() {
  const t = useT()
  return (
    <div className={styles.empty}>
      <div className={styles.emptyArt}>
        <EmptyArt />
      </div>
      <div>{t('empty.description')}</div>
    </div>
  )
}
