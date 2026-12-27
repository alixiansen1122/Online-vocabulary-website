# 腾讯云版 · codex/tencent

## AI 学习教练 · 实现计划与任务交接

**[打开任务表，查看当前进度和下一步](docs/agent-plan.md)** · [交接规则](AGENTS.md) · [跳到腾讯云部署说明](#第一次开通)

**[QQ 和微信登录配置与验收](docs/social-login.md)** · 已支持网站登录和原邮箱账号绑定。两个入口默认关闭，须完成平台审核、配置身份源并联调后开启。

**[打开线上网站](https://conscious-caribou-d3dzpr55e45210-1301361865.tcloudbaseapp.com/)** · **[试用与联调记录](docs/agent-evaluation.md)**

打开「学习中心 → AI 教练」查看今日简报、错拼诊断、复习建议和雅思读写。单词页可点「AI 助手」或例句后的「AI 解析」。设置里的学习教练已合并到学习中心。本地计划和记忆卡对访客开放。云端功能需要登录，按北京时间零点刷新。通用、阅读、作文分别计数。详见[使用和部署说明](docs/agent-evaluation.md)。

**界面与复习**　按 Ctrl / ⌘ + K 搜索单词、工具和设置。单词详情支持标准、极简和图像布局。学习中心首页可续练和调整每日目标。复习中心支持一键智能复习，更多入口在「全部工具」。详见[界面和操作](docs/garden.md#界面和操作)。

**D01 · 学习中心升级**。新增定制导航、混合复习、复习断点、日历和成长花园、智能词本、个人图书馆、跟读和学习搭子。AI 自习室支持可选的学习记忆和手动跨设备同步。腾讯部署需先执行 [learning.sql](cloudbase/learning.sql)。详见[使用、隐私与验收](docs/garden.md)。

**C01 · AI 自习室**。从单词页「AI 助手」、手机词表「AI」或学习中心的 AI 教练进入，单词详情可点「AI 助手 → 自由对话」带上当前词。支持对话、老师配置、资料选择和本机学习操作。提问前可以改选「自由问答」或「本机操作」。历史默认留在当前浏览器，个人笔记和生词本继续使用原有同步。详见[功能及部署](docs/chat-room.md)。

### 支持者中心

登录后进入「学习中心 → 支持者中心」。单词发音、词书、联想记忆图、拼写与释义复习和云同步仍然免费。

| 身份 | 费用 | 每日通用 / 阅读 / 作文 |
| --- | --- | --- |
| 免费 | ¥0 | 5 / 1 / 1 |
| 永久支持者 | ¥19.9 一次开通 | 15 / 3 / 2 |
| 升级前已开通的永久支持者 | 保留原权益 | 50 / 10 / 5 |
| AI Pro | ¥6.9 月卡或 ¥59.9 年卡 | 100 / 20 / 10 |

Pro 按次购买，无自动扣款。有效期内拥有主题和报告权益，续期从原到期时间顺延，到期后恢复原身份。爱发电按订单留言绑定，微信和支付宝人工核实。普通赞助不自动开通会员。参见[会员部署和核对](docs/membership.md)。

用户说「我只有 10 分钟，帮我复习最近一周的错词」，教练查询真实学习记录，给出可核对的词单。用户点「开始」进入现有拼写练习，完成后看到本轮结果和下一步建议。

| 阶段 | 任务 | 可验收的成果 | 预估人日 |
| --- | --- | --- | --- |
| 1 · 本地原型 | A01–A03 | 查询错词、按时间选词、启动练习并记录结果 | 3–5 |
| 2 · Agent 首版 | A04–A07 | 自然语言调用工具、展示真实执行记录、按表现调整并通过评测 | 5–8 |
| 3 · 个性化 | A08–A10 | 确认后建词本、可编辑的长期记忆、情景对话 | 5–8 |
| 4 · 扩展 | A11–A12 | 个性化阅读、评估是否值得拆分多个 Agent | 3–5 |

给下一位 AI 的指令可直接复制：

> 请切到 codex/tencent，先读 AGENTS.md 和 docs/agent-plan.md。核对远端与最新交接，优先处理最新交接中可验证的待验收项，或执行第一个依赖已完成且未被认领的任务。按该行验收，更新任务状态和交接记录，说明测试结果及下一步。遵守本次授权范围。


这个分支默认构建 EdgeOne Makers 静态站，例句由 edge-functions/api/examples.js 提供。浏览器通过 CloudBase JS SDK v3 和 PostgreSQL 登录、同步。ChatGPT 账号版请使用 [codex/chatgpt](https://github.com/alixiansen1122/Online-vocabulary-website/tree/codex/chatgpt)，两个平台的身份和数据库独立。相同邮箱不会自动关联。

## 第一次开通

1. 进入 [CloudBase 控制台](https://tcb.cloud.tencent.com/)，选择免费体验版，创建 PostgreSQL 环境。记下完整环境 ID 和地域。确认购买页实付为零，若无免费资格请暂停，不必开通付费套餐。免费资源有额度与到期日，请设置续期提醒并保留本地备份。参见[官方计费页](https://cloud.tencent.com/document/product/876/127357)。
2. 打开「数据库 → SQL 编辑器」，在新环境执行完整的 [cloudbase/reader.sql](cloudbase/reader.sql)。脚本创建三张表、按 auth.uid() 隔离的行级权限和 reader_sync 函数。可重复运行，不删除已有学习记录。请保持 RLS 开启，不要给匿名角色授权。参见[官方 PostgreSQL 快速体验](https://docs.cloudbase.net/database/postgresql/quickstart)。
3. 在「身份认证 → 登录方式」启用邮箱验证码，开启内置邮件代发或配置自己的 SMTP，允许首次邮箱验证注册。只启用需要的登录方式。建议在正式开放前设置发码频率限制。参见[邮件服务配置](https://docs.cloudbase.net/authentication-v2/method/email-login)。
4. 在「API Key」创建 **Publishable Key**，供 Web 客户端使用。不要填入服务端 API Key、SecretId、SecretKey、数据库密码或 SMTP 密码。所有 VITE_ 变量都会进入前端构建产物。
5. 在 EdgeOne Makers 从 GitHub 导入仓库，选择分支 `codex/tencent`，根目录为仓库根，选择 Vite 或自定义静态站点，使用 Node 22.12 以上或 24。仓库已提供 [edgeone.json](edgeone.json)，安装命令为 `npm ci`，构建命令为 `npm run build`，输出目录为 `dist-tencent`。请用完整 Git 项目部署以包含例句边缘函数。
6. 在 Makers 构建环境中配置下表变量，然后重新构建。到 CloudBase「HTTP 网关 → 跨域设置」添加实际访问域名，使用固定的生产域名。只添加可信的测试或正式域名。参见[安全域名说明](https://docs.cloudbase.net/service/safety-domain)。未配置时，网页仅提供本机学习，不能同步到账号。

| 构建变量 | 值 |
| --- | --- |
| VITE_CLOUDBASE_ENV_ID | 完整的 CloudBase 环境 ID |
| VITE_CLOUDBASE_REGION | 控制台所示地域，例如 ap-shanghai |
| VITE_CLOUDBASE_PUBLISHABLE_KEY | 当前环境的 Web Publishable Key |
| VITE_QQ_LOGIN | QQ 互联与 CloudBase 的 qq 身份源配置后设为 true |
| VITE_WECHAT_LOGIN | 微信开放平台网站应用与 wx_open 身份源配置后设为 true |

## 用 CloudBase 默认域名测试

已开通 PostgreSQL 的环境也可以直接使用 CloudBase 静态托管，不必开通 EdgeOne。先完成上面的数据库、邮箱和 Publishable Key 配置，再按以下步骤操作。默认域名仅用于测试，有访问频率限制。参见[默认域名说明](https://docs.cloudbase.net/service/introduce)。

1. 用 CloudBase CLI 登录，运行 `tcb hosting detail -e <环境ID>` 查看网站域名，确认网站域名已加入安全域名。用 `tcb hosting list` 检查根目录是否已有其他网站，避免覆盖已有站点。
2. 需要在线双语例句时，在项目根目录执行以下 PowerShell 命令。云函数 V2 使用 Node.js 24，打包时只复制例句处理代码。替换占位符，网站地址只填 HTTPS 协议和域名。首次部署才需要新增网关路由，保留网关的安全域名检查。

```powershell
$envId = "<环境ID>"
node scripts/prepare-cloudbase-examples.mjs "https://<静态网站域名>"
Push-Location .cache/cloudbase
try {
  tcb fn deploy reader-examples --httpFn --runtime Nodejs24.11 --install-dependency false -e $envId
} finally {
  Pop-Location
}
tcb gateway route add -e $envId --path /api/examples --target function:reader-examples
```

3. 将上表三项和 `VITE_EXAMPLES_URL=https://<网关域名>/api/examples` 写入 Git 忽略的 `.env.production.local`。网关域名可用 `tcb gateway domain list -e $envId` 查询。EdgeOne 部署保持该变量为空。更换站点域名后需同时更新安全域名和云函数的 READER_ORIGIN。
4. 执行 `npm ci` 和 `npm run build`，确认构建成功后执行 `tcb hosting deploy ./dist-tencent -e $envId --verify`。发布只上传构建目录，不清理其他文件。使用下文模拟测试时，将 `VITE_EXAMPLES_URL` 临时设为 `/api/examples`，测试构建不可发布。

## 上线验收

先用测试邮箱收码。进入仪表盘核对账号和同步状态，收藏一个测试词，新增一条笔记并完成一次拼写。等待保存后，在另一台设备登录相同账号，核对记录。退出并换另一个邮箱，确认看不到前一账号的数据。验证例句、备份导出和重新导入后再迁移正式数据。

同一网址同一浏览器的「仅在本机学习」数据可在账号仪表盘选择「合并本机记录」。没有确认不会自动上传，退出账号后本机副本仍在。记录按环境 ID 和用户 ID 分开缓存。已登录的页面临时断网可继续学习，联网后重试，启动和返回前台时拉取更新。离线时不要清理网站存储。大词书采用分片上传，提交前检查版本，未获确认的更改保留在本机队列。

## 保护原有数据

1. 在保存进度的旧网址、原浏览器中打开仪表盘 → 数据迁移与备份 → 导出备份。每台有独立记录的设备分别保存 JSON，勿提交到 Git。
2. 新地址无法自动读取原域名的本机数据库。登录目标账号，等仪表盘提示同步完成，已有云端记录时先另存一份备份。
3. 选择「合并备份」，核对弹窗中的邮箱。合并会保留已有收藏、按事件 ID 去重、保留冲突笔记，非空账号沿用原设置与已有位置。相同编号的词书内容不一致时停止合并。导入原件和合并前快照保存在该浏览器的本机恢复点中。
4. 等待同步完成，在另一台设备登录同一账号，核对词书、进度、笔记和统计后再考虑停用旧站。失败时请保留浏览器数据，联网后在原账号重试。不要删除旧备份。尚未上传的记录仅在原浏览器中。

## 本地验证

建议 Node 24 和 Chrome。运行 `npm ci`、`npm test`、`npm run typecheck`、`npm run lint`。真实环境开发可从 .env.example 复制到 .env.local，填入上表三项后执行 `npm run dev`。将本地开发域名加入安全域名列表。不提交 .env.local。

以下命令只用于 PowerShell 隔离测试，模拟邮件和登录网关，使用真实 SDK、Chrome 以及内存中的 PostgreSQL。不要将测试变量配置到线上。

```powershell
$env:VITE_CLOUDBASE_ENV_ID = "local-test-123456"
$env:VITE_CLOUDBASE_PUBLISHABLE_KEY = "local-publishable-fixture"
$env:VITE_CLOUDBASE_REGION = "ap-shanghai"
npm.cmd run build
node scripts/verify-tencent.mjs
```

独立站历史版本仍可通过 `npm run build:standalone` 构建到 dist-spa。原有单词数据和记忆图位于 src/data 和 public/memory-images。
