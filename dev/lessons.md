# 经验

踩过的坑和对应做法。每条一句结论，必要时加一句原因。

## 本机环境

- eth0 的 IPv6 地址会周期性地因 DAD 失败被删除：Chromium 以 `ERR_NETWORK_CHANGED` 中断请求，git 和 curl 也会间歇解析
  失败。测试在只有回环的网络命名空间里跑：`unshare -rn sh -c 'ip link set lo up && pnpm check'`。不要在仓库里为此加绕过。
- 内存紧张：不要同时跑两套测试；交换分区满时 Playwright 可能超时，空闲后重跑。
- 没有 `gh`。查 CI 用公开 API：`curl https://api.github.com/repos/bibipala/vellum-ui/actions/runs`，解析 JSON 时用
  `strict=False`（提交信息里有控制字符）。
- 结束后台进程按 PID，不要用 `pkill -f`：模式会匹配到执行命令的 shell 自己。
- 网络重试循环要判断命令自身的退出码，不要用管道之后或 `ls-remote` 的结果代替。
- 修改 `package.json` 后 pnpm 12 会触发一次联网的供应链锁文件校验，在无外网的 `unshare -rn` 里会挂起；改完 `package.json` 先在命名空间外跑一次 `pnpm lint` 更新缓存再进 `unshare -rn`。

## 测试

- 动效的中间状态用 `pauseTransition`（`test/browser/animation.ts`）暂停真实过渡并设置 `currentTime`，不按墙钟采样。
- 防抖不要假设两次 `userEvent.fill` 落在同一个窗口里；用原生输入事件、`act` 和假时钟。
- 单帧采样等一个 rAF，绘制后稳定等两个。
- 对话框的焦点要等进场结束后再断言。Tooltip 会挡住同一按钮打开的菜单，点菜单前先移开指针。
- 深色模式渲染：`render(ui, { colorMode: 'dark' })`。
- 统计序列化次数用 `toJSON` 计数，不用 getter：React 19 开发版会读 getter。
- 性能测试受整机负载影响大，判断回归前在空闲时重跑。
- 只在 CI 运行的引擎（Playwright WebKit）失败时，先让测试在失败信息里带上诊断（如 transform、加载状态），再改库代码。
- 已知的 CI 偶发：`charts-motion`（墙钟断言）、CommandPalette 的异步 `onSearch`（防抖竞争）。

## 组件实现

- effect 不依赖使用方传入的数组、对象或回调的身份：回调放进 ref，触发条件用结构键。
- antd 的样式在 `@layer antd`；本库零优先级的默认样式放在它之前的 `vellum-defaults` 层，且样式表顶部显式声明 `@layer vellum-defaults, antd;` 防止加载顺序反转。
- 按名称解析的图标注册表无法 tree-shake；不做懒加载，否则首帧图标空白。
- 可选 peer（`echarts`、`@ant-design/x-markdown`）不能出现在核心入口的导入图里（含懒加载的 chunk），`scripts/build.ts`
  会检查。
- 各入口通过相对路径共用同一份 context 模块，`pnpm test:package` 会检查。
- `useDelayedPending` 的浏览器假时钟只假 `Date` 不假 `performance`，计时用 `Date.now()` 并对时间倒退下限钳 0。
- `ImageView` 在飞入/飞回阶段锁定 `box` 尺寸（测量结果落定后再收紧），避免变换 `scale` 与缩小后的框叠加造成画面骤缩。
- `import type { ... }` 与值导入拆开写，不要混进 `import { type X, fn }`，否则 api-extractor 会把类型导入输出成值导入。
- React 19 的 `<style href precedence>` 是不可变、只追加的提升资源，不能用于运行时切换主题变量；动态 `<style>` 仍在 `useInsertionEffect` 中更新并在卸载时清理。
- 组件样式模块不在级联层里，层里的规则（皮肤 CSS、使用方的层）改不了组件的声明；要让外部改外观，组件 CSS 读带回退的自定义属性。
- Chromium 的 `backdrop-filter: url(#svg) blur()`：`blur()` 在盒子边缘读取未经 SVG 滤镜处理的背景，留下一圈清晰条带；模糊要放进 SVG 滤镜内部。
- `@scope (A)` 里的普通选择器隐含 `:scope` 后代组合，作用域根元素自身只有 `:scope` 能选中。
- Chromium 中带 `backdrop-filter`（以及 filter、opacity < 1、mask）的元素是背景根：它里面的元素的背景滤镜看不到它之外的页面。
- 白色的高光在深色背景上亮得多，玻璃高光的强度要按明暗模式分别设置。
- 组件导出依赖 TypeScript 推断 `JSX.Element` 时，不要在文件里从 `'react'` 导入 `JSX`（局部变量改用 `ReactElement`），否则 api-extractor 会把所有 `JSX.Element` 别名冲突输出为 `JSX`。

## WebKitGTK

- 用 `dev/tools/webkitgtk-probe.py` 驱动本机的 WebKitGTK（`xvfb-run -a python3 -I …`，在回环命名空间里）。要用显示出来的
  `Gtk.Window`：离屏窗口没有焦点，`:focus-visible` 不匹配。
- WebKitGTK 的文字比 Chromium 宽 1–2%：列宽、按钮宽度不要按 Chromium 下刚好放得下来定。
- WebKitGTK 的布局开销约为 Chromium 的 5 倍：动画期间不要每帧改变布局（如 `grid-template-columns`）。
- 无头 Chromium 隐藏滚动条、布局宽约 10 px；比较溢出要量 `scrollWidth` 和 `clientWidth`。
- `webkit_web_view_get_snapshot` 截不到合成层效果（如 `backdrop-filter`）；看真实渲染要在 Xvfb 里用 `import -window root` 截屏。
- WebKitGTK 不渲染 `backdrop-filter: url(#svg)`（`CSS.supports` 仍返回 true）；SVG 滤镜只在 `filter` 上生效，只作用于元素自身的内容。

## 发布

- 先确认 `main` 推送成功再推 tag。tag 先到时发布流程会在 main ancestry 检查失败（不会发布），推上 `main` 后按 AGENTS.md
  删除并重新推送同一个 tag。

## 使用方报告的问题

- 先看使用方的用法：例如抽屉没有关闭动画，原因是使用方条件挂载（`{show && <Drawer open />}`）。
