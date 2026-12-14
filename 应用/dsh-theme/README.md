# 桑多涅 · 午后茶歇

这是由 DeepSeek Harness（DSH）加载的本地界面插件。安装和修改问候语请看[项目使用说明](../../使用说明.md)。日常使用无需安装 Node.js 或手动修改本目录。

## 欢迎页

新建会话时，左侧显示发条茶杯和问候语，右侧显示捧着茶杯的桑多涅。进入对话后，插画会移到展开的侧栏下方。窗口较矮时，插画自动隐藏，为会话列表腾出空间。配色跟随 DSH 的「设置 → 通用 → 外观」。

在项目的配置工具中填写称呼和欢迎语，保存后完全退出 DSH（包括系统托盘里的 DSH），再打开新会话查看效果。

| 称呼 | 欢迎语 | 显示效果 |
| --- | --- | --- |
| 旅行者（默认） | 留空 | 下午好，旅行者（随本机时间变化） |
| 小满 | 茶会该开始了 | 茶会该开始了，小满 |
| 留空 | 茶已经泡好了 | 茶已经泡好了 |

称呼最多显示 12 个字符，欢迎语最多显示 20 个字符。插件会在两者之间自动加逗号。如果欢迎语末尾已有逗号、感叹号等标点，就沿用原有标点。所有文字均按纯文本显示。

在 DSH 的「插件」里搜索 `sandrone-tea`，可以单独停用或卸载「桑多涅 · 午后茶歇」。启动动画由启动工具负责，和这个界面插件分开管理。

## 开发和测试

在本目录使用 Node.js 22 或更高版本即可运行下面的命令，无需安装其他依赖，也不会启动 DSH。

```powershell
node build.mjs
node build.mjs --check
node test.mjs
```

第一条命令用 `client.source.js`、`theme.css`、`../art/dsh.svg` 和 `../icons/dsh.svg` 生成公版 `client.js`。第二条只检查产物与源码是否一致。第三条检查主题配色、对比度、插画、插件停用、插槽冲突和问候语。要在其他位置生成或检查文件，给相应命令加上 `--output "文件路径"`，支持绝对路径。

发布时应保留默认称呼「旅行者」和空白欢迎语。安装工具在本机安装副本中写入 `name` 和 `greeting`，两项内容必须经过 JSON 序列化。请勿提交带有个人称呼的安装副本。插件运行时使用内嵌的 SVG，不访问网络、不读取聊天记录。

本版保留 DSH 0.2.1-rc.3 的主题接口，并适配 DSH 0.3.0-rc.2 的当前令牌与插槽。插件通过 `ctx.theme.overrideTokens` 设置深浅主题，通过 `conversation.hero.brand.mark` 显示问候语。如已有其他插件占用这个位置，就保留原内容。`shell.overlay` 仅用于挂载样式表。升级 DSH 后，如果只剩配色、看不到人物或问候语，先检查是否有其他插件占用欢迎页，再核对 `theme.css` 中的类名是否仍与新版 DSH 一致。

聊天背景色现在也通过 `--dsw-specific-bubble` 主题令牌覆盖，因此 DSH 0.3 更改气泡的 CSS 模块名后仍能保留茶色。0.3 的视觉结构已对照安装包检查；完整实机效果以当前 DSH 中加载后的画面为准。

相关资料见 DSH 的[插件管理器](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.1-rc.3/packages/client/ui-plugin-manager/README.zh.md)和[主题服务](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.1-rc.3/packages/client/ui-theme/README.zh.md)。
