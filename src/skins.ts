/**
 * vellum-ui/skins —— 皮肤：叠加在主题之上的材质层，传给 ThemeProvider 的 `skin`。
 *
 * 全部皮肤从这一个入口导出，皮肤的 CSS 以字符串随 JS 发布、由 ThemeProvider 注入，使用方的打包器按导出去掉没用到的
 * 皮肤。本入口与核心入口共用同一份模块（主题上下文、令牌）：发布产物中它按相对路径导入核心模块，核心入口不引用本入口。
 * 皮肤的类型 `SkinDefinition` 在核心入口，从 `vellum-ui` 导入。
 */

export { liquidGlassSkin } from './skins/liquid-glass/index.ts'
