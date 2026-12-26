# 在 iPhone 和 iPad 上安装《口袋玩具铺》

构建号 17 要求 iOS 或 iPadOS 17.0 及以上版本。iPhone 使用横屏，向左、向右握持均可。iPad 仍允许横竖屏。重新编译时，工程采用当前 Xcode 推荐的最低部署版本。SwiftUI 外壳通过 WKWebView 载入随包附带的游戏，安装后可以离线游玩。首次登录、生成签名和验证开发者身份可能需要联网。

本版在首页右上角增加了「发条谜局」。先试第 1 关，按住棋盘上的金钥匙可以看落点，移出取消，松手转动。第 6 关可试玩彩球与回旋镖齐发。谜局进度单独记录，正式关卡进度沿用原存档。

## 先看手里的文件

- **下载了 Xcode 版 ZIP**。完整解压，进入其中的 `Pocket-Toyshop-3.1.1` 文件夹。里面已经有游戏和图标，无需安装 Node.js。
- **克隆了整个仓库**。直接从仓库根目录开始。只有修改了游戏源码、图片或音效后，才需要重新生成 HTML。
- **只下载了 unsigned.ipa**。这是给已有 iOS 签名流程的开发者使用的 Release 包，未附开发者证书或设备描述文件。iPhone 无法直接安装这个文件。个人试玩建议改用 Xcode 版 ZIP，按下文操作。

解压后的关键文件应保持以下相对位置。Xcode 会从工程的上一级读取游戏文件。

```text
Pocket-Toyshop-3.1.1/
├── CloudPop-Isles.html
└── apple/
    ├── CloudPopIsles.xcodeproj
    ├── CloudPopIslesApp.swift
    ├── Assets.xcassets/
    └── README.md
```

## 第一次运行

1. 在 Mac 上安装并打开完整 Xcode，完成首次设置。进入 **Xcode → Settings → Accounts** 或 **Apple Accounts**，用自己的 Apple 账户登录。
2. 打开 `apple/CloudPopIsles.xcodeproj`。在左侧选中蓝色工程图标，再选 **Targets → CloudPopIsles → Signing & Capabilities**。
3. 保持 **Automatically manage signing** 开启，选择自己的 **Team**。免费个人测试可以选择 **Personal Team**。如 Xcode 提示标识符无法注册，首次安装时可将 **Bundle Identifier** 改成自己独有的值，例如 `com.yourname.pockettoyshop`。已有存档时先查看下方的更新说明。
4. 用数据线连接并解锁设备，按提示信任这台 Mac。若系统要求启用开发者模式，在 iPhone 的 **设置 → 隐私与安全性 → 开发者模式** 中开启，按系统提示重启并确认。
5. 在 Xcode 顶部选 **CloudPopIsles** 方案和自己的 iPhone 或 iPad，按 **⌘R**。等安装完成后从主屏幕打开「口袋玩具铺」。
6. 若 iPhone 提示开发者尚未受信任，进入 **设置 → 通用 → VPN 与设备管理**，核对「开发者 App」显示的身份，只信任刚才用于签名的本人账户。

只在 Mac 上看效果时，可把目标设备换成已安装的 iOS 模拟器，按 **⌘R**。真机 IPA 不能直接用作模拟器版。

## 更新、到期与存档

- 免费 Personal Team 的预置描述文件自签发起 **7 天**有效。到期后，连接并解锁手机，用原账户、原 Team 和原 Bundle Identifier 重新运行工程。安装日期与签发日期可能不同。
- 更新前保留旧 App，使用相同身份覆盖安装。卸载应用、更换 Bundle Identifier 或清除数据可能导致进度无法继续读取。当前版本没有云同步或玩家存档导出功能。
- 不希望定期签名时，可将仓库的 Web 包部署到 HTTPS，使用 Safari 添加到主屏幕。网页与原生 App 的本地进度相互独立。
- 修改了完整仓库里的游戏代码后，在仓库根目录依次执行 `pnpm install --frozen-lockfile` 和 `pnpm build:single`，然后回到 Xcode 重新运行。

## 遇到问题

| 现象 | 先检查这里 |
| --- | --- |
| Xcode 找不到游戏文件 | 确认 `CloudPop-Isles.html` 和 `apple/` 同级，且没有只解压工程目录 |
| 看不到设备或设备不可用 | 解锁、检查数据线与配对状态，确认 Xcode 支持手机当前的系统版本 |
| 提示需要开发团队或描述文件 | 在目标的签名设置中核对账户、Team、自动签名和唯一标识符 |
| 已安装但 Xcode 启动失败 | 检查设备是否锁屏，再查看系统给出的开发者信任提示 |
| 运行的是旧界面 | 检查工程引用的 HTML 是否刚刚重新构建，单独更新 `dist/` 不会改变原生包 |

可进一步查看 Apple 的[开发者账户限制](https://developer.apple.com/cn/help/account/basics/about-your-developer-account/)和[真机及模拟器运行指南](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)。
