<p align="center">
  <img alt="邻座 Deskmate · 让 DeepSeek Harness 边做边聊" src="assets/deskmate.png" width="100%">
</p>

<p align="center"><a href="#安装">安装</a> · <a href="#什么时候开口">选择间隔</a> · <a href="#试试中途改方向">试试插话</a> · <a href="#how-it-works">English</a></p>

**邻座**是一款 DeepSeek Harness（DSH）插件。模型查资料、改代码、核对数据时，会在原对话里说说刚发现了什么，准备往哪儿走。你看出方向偏了，就能趁它还没走远插一句话。

> **DSH**　东店核对完成，实际期末为 45，与报表一致。接下来查看西店的登记表。
>
> **你**　临时换范围，东、西、南三家都放下，现在只核北店。
>
> **DSH**　好，现在只看北店，从登记表开始逐份核到最终更正单。

这段对话来自一次虚构库存实测，省略了文件路径和工具行。DSH 接到插话后，后续六次读取全是北店资料。最后查出北店有 50 件，报表少记了 3 件。

## 安装

在 DSH 侧栏打开 **插件 → 添加插件**，粘贴下面的安装地址，安装后启用「邻座」。

```text
https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.0/dsh-deskmate-0.3.0.tgz
```

也可以 [下载安装包](https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.0/dsh-deskmate-0.3.0.tgz)，在同一入口粘贴本地绝对路径。使用桌面版 CLI 的用户可以运行以下命令。

```sh
dsh plugin --profile desktop add https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.0/dsh-deskmate-0.3.0.tgz
```

已在 macOS 的 DSH 0.3.0-rc.4 桌面版验证。升级后若仍看到旧版选项，等正在运行的任务结束，退出并重新打开 DSH。插件不需要额外的模型、API Key 或构建步骤。

## 什么时候开口

装好默认用**标准模式**。要调整，打开 **插件 → 邻座 → 配置 → 进展间隔**，选好后点「保存」。在下一步检查提醒时生效。

| 模式 | 适合什么情况 | 提醒方式 |
| --- | --- | --- |
| 短模式 | 想跟着看每一步 | 每批工具调用后提醒 |
| **标准模式** | 希望随时了解进展 | 连续 3 批操作或约 1 分钟没有新进展 |
| 长模式 | 有重要情况再告诉我 | 连续 8 批操作或约 3 分钟没有新进展 |
| 自定义 | 想自己定节奏 | 按你设置的秒数或分钟数提醒，不数操作批次 |

<img alt="邻座配置界面的四种进展间隔和自定义时间输入框" src="assets/interval.png" width="680">

**想让它安静 45 秒再报进展？** 选「自定义」，填 `45`，单位选「秒」。也可以设为 `5` 分钟。可填 1 到 86,400 秒，或 1 到 1,440 分钟，取整数。切回预设时，先前保存的自定义时长会保留。

- 从上一次进展或提醒开始计时。自定义模式下，短时间内连续读取许多文件也不会提前触发普通提醒。
- 插件在 DSH 准备下一步时检查间隔。工具运行中不会被定时打断，也不会单独发起一次模型请求。并行工具算一批。
- 短、标准模式下，开工时没有正文会补一次提醒。标准和长模式下，连续多次提醒后仍没进展，插件会逐渐拉开提醒的操作批数。
- 所有模式都优先处理插话和新出现的工具错误。模型也可能在关键选择前主动说明打算。实际发言次数由当前模型和任务决定。

### 计时实测

下图来自 DeepSeek V4.1 Flash 的一次桌面实测。间隔设为 8 秒，模型读了 7 份虚构单据。第 9.6 秒，DSH 进入下一步，邻座发出一次提醒。第 13 秒，模型说了第一句进展。第 20.8 秒，模型主动补充更正单的变化。整轮用时约 26 秒。

<img alt="DSH 中两条简短进展和核对结果，实际 50 件，报表少记 3 件" src="assets/progress.png" width="725">

## 试试中途改方向

在项目里新建会话，试试这个任务。

> 帮我只读检查项目的说明、源码和测试，找一个最值得修正的问题。先别改文件。

看到它准备读源码时，可以这样插话。

> 这次只看安装说明，别的先放下。

选择 **插话发送**。在 Mac 上，如果输入框当前显示「排队发送」，用 **⌘ + Enter** 插话。如果当前就是「插话发送」，用 **Enter** 即可。

DSH 负责把插话送到下一步，邻座提示模型先回应你的新要求。已经启动的工具可能继续执行。需要立刻中断时请点 DSH 的停止按钮。简单问答直接回答，想安静工作时也可以在任务里写「只给最终结果」。

## 能看到什么

进展由当前模型写在普通回复里。邻座提醒它说清已经确认的事实、遇到的阻碍和需要你判断的选择。插件不提取或展示模型的内部推理。

想看插件具体提醒了什么，点回复下方的 **在上下文视图中查看此轮 → 注入内容 → 通知 deskmate**。在详细视图里，这些提醒也可能直接显示为「上下文注入」。

### 数据与权限

插件使用 DSH 的设置服务保存间隔。主会话里只跟踪步骤、时间、有没有普通正文和工具是否报错，不保存对话副本或工具参数。插件本身不联网，不增加工具权限。进展指引和提醒会随原有请求交给你选择的模型，计入上下文，也可能出现在 DSH 的会话记录中。子智能体不会重复提醒。

## 本地验证

需要 Node.js 22.19+。单元测试只使用 Node 内置模块。集成测试使用真实 DSH、临时配置和模拟模型，覆盖安装、只读工具、失败、插话和四种进展间隔。没有模型费用。

```sh
npm test
npm run test:dsh
```

集成测试默认寻找 macOS 应用自带的 CLI，其他环境可通过 `DSH_CLI` 指定路径。运行 `npm pack --ignore-scripts` 即可打包。

## How it works

**Deskmate** brings short progress updates into your existing DeepSeek Harness conversation. Follow what the model has checked and redirect it through DSH’s native steering control before it goes too far.

Paste the [release package URL](https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.0/dsh-deskmate-0.3.0.tgz) into **Plugins → Add plugin**. Open **Plugins → Deskmate → Configure** to pick short, standard (default), long, or a custom interval in seconds or minutes. The settings panel is in Chinese.

Deskmate checks elapsed time between steps. It cannot interrupt a running tool. The model decides what to say, so a reminder does not guarantee an update. The plugin uses the active model and adds no separate API requests. Guidance and reminders count toward the model’s context.
