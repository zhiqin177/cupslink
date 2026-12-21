# 参与 cupslink

[项目首页](README.md) · [使用指南](docs/guide.md)

提交问题或改动时请用虚构情境。请勿附上真实聊天、录音、邀请码、凭据、联系方式、本机路径或未处理的日志。可以用内置「双人试玩」来复现收发问题。

## 从哪里读代码

| 入口 | 职责 |
|---|---|
| [server.mjs](server.mjs) 和 [lib/http.mjs](lib/http.mjs) | 启动本机服务、提供白名单内的静态资源、处理请求和投递时钟 |
| [public/](public/) | 无需打包的浏览器界面、写信流程、语音交互与 PWA 安装清单 |
| [lib/listener.mjs](lib/listener.mjs) | 本机规则回复、保密语句识别和选句整理 |
| [lib/service.mjs](lib/service.mjs) | 独立会话、配对、约定、草稿、预览、确认和撤销 |
| [lib/relay.mjs](lib/relay.mjs) | 根据双方权限、时区、免打扰和期限判定可否投递 |
| [lib/storage.mjs](lib/storage.mjs) | SQLite 事务、个人数据与双人共享内容的分开存储 |
| [lib/speech.mjs](lib/speech.mjs) | 接收临时音频、调用本地转写子进程、处理取消和超时 |

文字默认使用本地规则。助手扩展的测试使用内存模拟，无需外部服务。仓库不包含已配置的线上服务或模型权重。

## 验证改动

在 Node.js 22.16 或更新版本中执行。测试使用临时目录和独立端口，无需先启动应用。

```sh
npm test
node scripts/rules-check.mjs
```

未安装语音模型时，真实转写测试会标记为跳过。安装[本地语音](docs/guide.md#本地语音)后再次运行 `npm test` 即可覆盖这一项。浏览器回归还需要本机 Chrome，测试通过虚拟麦克风读取模型随附的示例录音。

```sh
npm run test:browser
node scripts/private-browser.mjs
node scripts/assistant-browser.mjs
npm run speech:browser
```

浏览器测试的截图默认写入系统临时目录。公开截图前，逐张检查是否使用了虚构内容。普通话回归语料在 [scripts/mandarin-pairs.json](scripts/mandarin-pairs.json)，[测试转写](test/fixtures/mandarin-asr.json) 来自这些句子的合成语音。具备 Swift 和普通话系统语音的 macOS 环境可运行 `node scripts/speech-pairs.mjs` 重新生成并对照。

## 修改收发流程时

- 新增测试说明两边各能看到什么，覆盖拒绝、取消和断线。
- 确认前不投递，确认后只传递核对过的内容。附件必须单独授权。
- 发送方不能查看对方的已读、静音或稍后再看状态。
- 重试不重复投递。暂停、解除配对或收紧权限后，旧授权不能使失效信件重新送达。
- 检查 `git diff --cached`。本机数据、模型、密钥、调试记录和私人配置均不得提交。
