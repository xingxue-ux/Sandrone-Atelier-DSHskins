<div align="center">

# 桑多涅 · 午后茶歇

**DeepSeek Harness 与 Codex 的 Windows 桌面主题**

[**下载 Windows x64 安装包**](https://github.com/ShiYuhao0913/Sandrone-Atelier-DSHskins/releases/download/v3.0.0/Sandrone-Atelier-v3.0.0-win-x64.zip)　·　[版本与校验值](https://github.com/ShiYuhao0913/Sandrone-Atelier-DSHskins/releases/tag/v3.0.0)　·　[中文使用说明](使用说明.md)

</div>

> **Fork 魔改版（xingxue-ux）｜纯 DSH 窗口内开场 + all-in-one**
>
> 这个 fork 把上游的蓝金开场动画搬进了 DSH 自己的窗口：**不用 `Sandrone.exe`、不用新建桌面快捷方式、不用改 Codex 配置**。原来的 DSH 图标照常启动，主窗口第一次出现时先铺上闭眼静态海报，等插件加载后的主线程空闲下来再启动桑多涅动效与茶会对白，避免开场卡顿；约六秒后淡出，按 Esc 或点右下角即可跳过。Windows 上开场期间还会把原生标题栏底色同步成透明，并保留清晰可见的深色窗口按钮；右上角不再露出深色方块，淡出开始即恢复。
>
> - **推荐一次安装：[应用/dsh-atelier](应用/dsh-atelier/README.md)（all-in-one，`@local/sandrone-atelier`）**：一个插件同时启用窗口内开场、茶会欢迎页、侧栏插画、输入区和茶色深浅配色，安装目录自包含
> - 只想要开场：[应用/dsh-opening](应用/dsh-opening/README.md)（`@local/sandrone-opening`，带可直接加载的默认产物与自测）
> - 界面主题：已同步适配 DSH `0.3.0-rc.2`，聊天气泡改用主题令牌染色，无需再依赖 0.2 的 CSS 模块名
> - 使用方式：在 DSH 的 **插件 → 添加插件** 中只选择 `应用/dsh-atelier`；如果想自由搭配，则改选 `应用/dsh-opening` 和／或 `应用/dsh-theme`。all-in-one 与两个单功能包不要同时启用
>
> 纯插件版只能从 DSH 窗口显示后开始播放；它不再承担“点击图标到窗口出现前”的等待，也不模拟真实的进程启动阶段。下面保留上游原版启动器、Codex 主题与构建说明。

![纯 DSH 插件在 DSH 自己窗口里播放的蓝金茶会开场](docs/dsh-in-window-opening.webp)

> 「这台新茶壶？我只改了十七处。」
>
> 「当然算微调。壶柄就没动过呀。」

![DSH 开场动画。发条茶杯转动，桑多涅从线稿中浮现，抬眼说起她改造的茶壶。](docs/dsh-opening.webp)

从桌面的「午后茶歇」入口打开应用，原客户端和动画一起启动。主窗口能响应时，动画就收起。如果应用已经开着，会直接切回原窗口。上面是完整预览，日常启动无需等它播完。

## 第一次使用

1. 先安装并打开一次 **DeepSeek Harness（DSH）** 或 **Codex** 桌面版。只装了其中一个也能用。
2. 保存手头的工作，完全退出要调整的客户端。DSH 可以从 **应用 → 退出** 关闭。
3. 解压 [Windows 安装包](https://github.com/ShiYuhao0913/Sandrone-Atelier-DSHskins/releases/download/v3.0.0/Sandrone-Atelier-v3.0.0-win-x64.zip)，双击 `Sandrone.exe`，勾选应用，点 **一键应用**。
4. 从桌面的 **DSH · 午后茶歇** 或 **Codex · 午后茶歇** 打开。原图标仍然可用，从原图标进入会跳过动画。

支持 Windows 10 / 11 x64，设置窗口需要 Microsoft Edge WebView2。发行包已包含 .NET 运行时，日常使用无需配置开发环境。程序尚未签名，下载后可在[发布页](https://github.com/ShiYuhao0913/Sandrone-Atelier-DSHskins/releases/tag/v3.0.0)核对 SHA-256。

## 两款应用各有一套茶具

| 功能 | DeepSeek Harness | Codex |
| --- | --- | --- |
| 开场 | 蓝金茶杯、齿轮与 16 组轮换对白 | 红金茶杯、怀表与缎带 |
| 进入应用后 | 茶会欢迎页、侧栏插画、输入区和深浅配色 | 浅色配色和字体，保留原有布局 |
| 个性化 | 自定义称呼、欢迎语或按时段问候 | 沿用客户端原有问候 |
| 实现方式 | DSH 内置插件管理器加载本地主题 | 写入可撤销的桌面外观配置 |

### DSH 的茶会邀请

新建会话时，桑多涅在茶桌边等你。开始聊天后，插画移到展开的侧栏下方。窗口较矮时，插画自动隐藏，给会话列表留出空间。

![DSH 新会话欢迎页，示例为“茶会该开始了，小满”](docs/welcome.png)

### Codex 的红金开场

同一场茶会，换上红金配色。启动完成后仍使用 Codex 自己的工作区。检测到已有自定义外观时，工具会保留原配色和字体。

![Codex 启动页，发条茶杯与红色缎带](docs/codex.png)

## 让她换个称呼

双击桌面的 **午后茶歇 · 设置**，勾选 DSH，填写称呼和欢迎语。右侧邀请函会实时预览，点 **保存并应用** 后重开 DSH 即可。

| 怎么称呼你 | 欢迎语 | 首页示例 |
| --- | --- | --- |
| 旅行者 | 留空 | 下午好，旅行者 |
| 小满 | 茶会该开始了 | 茶会该开始了，小满 |
| 留空 | 请坐，茶刚泡好。 | 请坐，茶刚泡好。 |

![设置窗口。左侧选择应用和问候语，右侧显示邀请函预览。](docs/settings.png)

只想欣赏开场时，点对应应用旁的 **预览**。想恢复原样时，先退出客户端，再勾选要还原的应用并点 **一键还原**。取消勾选只会跳过这次操作。

## 兼容性与隐私

- 本版在 Windows x64 上验证过 DSH `0.2.1-rc.3` 的主题安装和冷启动，以及 Codex 的程序识别和开场预览。客户端升级后可能需要重新适配。
- 进度标记来自进程创建、窗口出现和窗口响应等实际状态，无法显示模型或网络服务的内部加载百分比。按 **Esc** 可以提前收起开场。
- 个人问候保存在当前 Windows 用户目录中。主题无需提供账号密码、密钥或聊天记录。请勿将本机的 `%LOCALAPPDATA%\SandroneAtelier` 目录打包分享。
- 没找到客户端、欢迎页没变化或要彻底移除主题时，请查阅[常见问题和还原步骤](使用说明.md)。

## 从源码构建

在 Windows x64 上准备 .NET 9 SDK、Node.js 20 或更高版本和 PowerShell。第一次构建需要从 NuGet 恢复依赖。源码已包含渲染好的矢量图、首帧和图标。

```powershell
.\build.ps1
```

构建脚本会先生成并测试匿名 DSH 主题模板，再将静态资源、桌面程序和 .NET 运行时打包到 `dist/Sandrone.exe`。请将 `dist` 中的程序、说明和许可证一起分发。个人设置在运行时创建，构建脚本不读取已安装的主题或用户配置。

### 重新绘制与测试

仅在编辑插画、图标、动画或运行浏览器测试时需要下面的依赖和 Microsoft Edge。请在仓库根目录执行。

```powershell
Set-Location .\应用
npm install --no-save --package-lock=false @resvg/resvg-js@2.6.2 playwright-core@1.66.0
node src/illustrate.cjs
node src/poster.cjs
node src/test.cjs
node src/settings.test.cjs
Set-Location ..
.\build.ps1
```

`应用/index.html` 可直接预览动画。`应用/settings.html?demo=1` 是设置界面的静态演示，真实设置请用发行程序打开。构建后可以运行下列本地检查，不会启动任何客户端。

```powershell
Start-Process .\dist\Sandrone.exe -ArgumentList '--test-stages' -Wait -PassThru
Start-Process .\dist\Sandrone.exe -ArgumentList '--check' -Wait -PassThru
```

两项成功时退出码均为 0。第二项要求能识别至少一款客户端，结果写入 `%LOCALAPPDATA%\SandroneAtelier\Diagnostics\check.json`。

### 目录

- `应用/host` 包含应用检测、窗口交接、设置、安装与还原逻辑。
- `应用/src` 包含人物矢量源图、标题字形、动效脚本和界面测试。
- `应用/art` 和 `应用/icons` 是预览和打包所需的成品。
- [应用/dsh-theme](应用/dsh-theme/README.md) 包含 DSH 界面插件源码、离线构建器及测试。
- `应用/main.js` 管理开场状态和茶会对白。`应用/settings.*` 管理设置窗口和实时预览。

## 授权

本项目为非官方同人创作。原创程序代码采用 [MIT](LICENSE) 许可。角色、插画、字形、商标和其他第三方内容不在该许可范围内，详见 [NOTICE.md](NOTICE.md)。
