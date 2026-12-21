# 腾讯云邮箱版 · codex/tencent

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
