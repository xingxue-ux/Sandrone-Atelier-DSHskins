# 桑多涅 · 午后茶歇（all-in-one）

`@local/sandrone-atelier` 是本 fork 的**单包整合版**。在 DSH 里只添加这一个目录，就会同时启用：

- 蓝金茶会窗口内开场：先用闭眼静态海报覆盖窗口，等 DSH 插件加载后的主线程安静下来再启动发条热气动效、16 组两段式对白与约 6.2 秒的淡出计时，避免启动期卡一下；支持 Esc／按钮跳过、模态焦点隔离；Windows 上开场期间通过主题令牌把原生标题栏底色同步为透明，并保留高对比深色窗口按钮，右上角不再露出深色标题栏块，淡出开始即恢复；
- 茶会欢迎页（默认称呼“旅行者”、欢迎语留空并按时段问候）、侧栏人物插画、输入框装饰和深浅配色；
- 31 个主题令牌（含 `--dsw-specific-bubble` 茶色聊天气泡）。

![all-in-one 在 DSH 0.3.0-rc.2 中的开场与主题](../../docs/dsh-in-window-opening.webp)

## 使用

默认产物 `client.js` 已随仓库提交，日常使用不需要 Node.js。在 DSH 中打开 **插件 → 添加插件**，选择本目录（`应用/dsh-atelier`）并启用即可。

从命令行也可以安装：

```powershell
dsh plugin --profile desktop add .\应用\dsh-atelier --config.offline=true --config.ignore-scripts=true
```

只想保留其中一个功能时，停用本包，再单独安装 [dsh-opening](../dsh-opening/README.md) 或 [dsh-theme](../dsh-theme/README.md)。**all-in-one 与这两个单功能包不要同时启用**，否则会重复注册同名插槽并可能出现两套开场。

all-in-one 内置的是匿名默认主题模板（称呼“旅行者”、欢迎语留空、按时段问候）。上游 Windows 设置窗口负责定制并改写单独的主题包；本整合包不依赖那个进程。如果既要用设置窗口定制称呼／欢迎语、又要保留开场，请停用 all-in-one，改用 `dsh-theme`＋`dsh-opening` 两个单功能包。

## 构建与测试

```powershell
Set-Location .\应用\dsh-atelier
node build.mjs
node build.mjs --check
node test.mjs
```

`build.mjs` 会先对 `dsh-theme` 与 `dsh-opening` 的已生成构建产物执行 `--check`，再把两个完整客户端 bundle 组合成一个 `@local/sandrone-atelier` 包。因此运行整合包构建前，两个单功能包的 `client.js` 必须与各自源码一致。

生成物是**自包含**的：安装目录只需要本目录，不再依赖相邻的 `dsh-theme` 或 `dsh-opening` 被安装。组合入口用同一个 `apply(ctx)` 调用两个功能的注册逻辑，主题覆盖、样式表、欢迎语和开场层都挂在同一个插件上下文上，停用或卸载本包会一起清理。

`test.mjs` 在 Node 的 `vm` 中实际执行整合后的完整 bundle，用一个极小的模拟 React／Cordis 上下文验证：

- 对外只有一个包 id `@local/sandrone-atelier` 和一个插件；
- `apply` 后主题令牌为 31 个，茶色气泡令牌正确；
- 注册了 `sandrone.tea.sheet`、`conversation.hero.brand.mark`（优先级 1000000）与 `sandrone.opening`（`shell.overlay`，order 1000）；
- 样式表包含茶会主题规则，横幅返回 `snd-tea` 组件；
- 一次释放所有 effect／slot disposer 后主题层和三个入口全部撤销；
- 产物中没有网络、动态执行或 DOM 注入 API。

## 组成

| 文件 | 作用 |
| --- | --- |
| `atelier.template.js` | 单包入口：捕获两个已构建客户端模块，暴露一个同时注入 `theme`、`slots` 的插件。 |
| `build.mjs` | 校验两个子包的产物是否最新，将完整源码嵌入生成 `client.js`。 |
| `client.js` | 可直接加载的自包含默认产物。 |
| `package.json` / `cordis.patch.yml` | 一个 Loader 行 `sandrone-atelier`、包名 `@local/sandrone-atelier`。 |
| `test.mjs` | 单包集成与清理测试。 |

## 边界

窗口内开场最早只能从 DSH 主窗口首次显示时开始，不覆盖窗口出现前隐藏的后端启动时间，也不模拟真实进程进度；原生登录欢迎窗口不加载客户端插件。授权范围沿用上游 [NOTICE.md](../../NOTICE.md)。
