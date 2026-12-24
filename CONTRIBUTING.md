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

未安装语音模型时，真实转写测试会标记为跳过。安装[本地语音](docs/guide.md#本地语音)后再次运行 `npm test` 即可覆盖这一项。浏览器回归需要本机 Chrome 和开发依赖。先执行 `npm ci --ignore-scripts`，再执行 `npm run speech:install` 获取已校验的模型和示例录音。涉及麦克风的测试会通过虚拟设备读取该示例。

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

## 发布前检查

每次推送、上传截图或添加附件前都要重新检查。请在本机完成扫描，避免向外部扫描服务提交仓库或用户文件。

1. **限定文件范围。** 先同步目标分支，再用 `git add -- <路径>` 逐项暂存。对照 `git status --short`、`git diff --cached --stat` 和 `git diff --cached` 检查新增、删除、重命名与二进制文件。不要把工作目录整体加入暂存区。
2. **核对图片与附件。** 使用临时库和独立浏览器运行双人试玩。逐张查看截图、图标和 SVG 内嵌图片，检查元数据与文件名。排除真实对话、联系方式、账号资料、邀请码、二维码、录音与私有路径。只把确认过的展示图放入 [docs/images](docs/images/)。
3. **复核每个待推提交。** 对照 `git log --format=fuller origin/main..HEAD` 核对提交说明及作者、提交者邮箱。需要隐藏邮箱时使用 GitHub 的 noreply 地址。用 `git ls-tree -r HEAD` 检查最终文件清单，用本地密钥扫描器分别扫描导出的文件树和整个待推送区间。即使最终文件已删除，也要检查中间提交。
4. **确认可复现。** 用干净副本执行快速开始和测试，检查中英文首页的链接、图片、图标版本及应用清单。更换图标时，同步更新首页、状态页、应用清单和 [界面测试](test/design.test.mjs) 中的资源版本。推送后复查默认分支实际渲染的首页。

如发现密钥、令牌、环境配置、数据库、日志、备份、可用凭据或任何无法确认来源的文件，先暂停上传。排除风险并重新检查后再发布。
