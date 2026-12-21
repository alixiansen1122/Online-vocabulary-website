# 雅思词汇真经 · Cloudflare 账号版

`codex/cloudflare` 使用自建账号。新 Worker 名为 `ielts-vocab-sync`，配置在 `wrangler.reader.jsonc`。旧本机版使用独立的 `ielts-vocab-reader`，两个项目不共享浏览器存储。腾讯云和 ChatGPT 的实现分别保留在 `codex/tencent`、`codex/chatgpt`。

## 从旧站迁移

1. 在常用浏览器打开[旧站](https://ielts-vocab-reader.alixiansen1122.workers.dev/)，从「仪表盘 → 数据迁移与备份」导出 JSON，保留文件和原浏览器数据。
2. 在新站注册账号，打开「仪表盘 → 合并备份」选择 JSON。在新站以游客身份学习的记录可用「合并本机记录」导入。跨域名必须用文件。
3. 等到仪表盘显示已保存至云端，在另一台设备登录并核对词书、位置、收藏、笔记和统计。账号已有记录时会优先保留现有设置与同书位置，合并前保留恢复点和原件。编号相同但内容不同的词书会中止合并。
4. 邮箱在这里仅作登录名，无邮件验证或密码找回。请用密码管理器保存密码。退出前页面会尝试上传队列。断网期间可以在已经打开的页面继续学习，未同步内容只在当前浏览器中。离线时不要清除网站数据。共用设备请使用单独的浏览器配置文件，本机数据库没有加密。

## 本地开发与测试

使用 Node.js 24 及 Chrome。执行 `npm ci`、`npm test`、`npm run typecheck`、`npm run lint` 和 `npm run test:cloudflare`。最后一项构建 SPA 和 Worker，在 Miniflare 及独立 Chrome 上下文中运行，模拟 Turnstile 的出站响应，不连接真实用户数据库。另可执行 `node scripts/estimate-reader-storage.mjs` 查看 1,000 个注册账号、100 个日活账号、30 天合成数据的存储样例。

本地手工调试可运行 `npm run build`，然后 `npx wrangler d1 migrations apply DB --local -c wrangler.reader.jsonc` 和 `npm start`。手工登录还需要为本地测试主机配置独立 Turnstile 和开发专用 AUTH_SECRET。

## 配置与发布

- 在同一 Cloudflare 账号开通 [R2](https://developers.cloudflare.com/r2/get-started/)，创建私有标准存储桶 `ielts-vocab-sync-private`，不要开启公共访问。确保 D1 绑定指向新站专用库。复制部署到其他账号时要先更换配置中的库 ID、Worker 和桶名。
- 在 [Turnstile](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) 创建 Managed 组件，仅允许新站主机名，预先放行关闭。将 Sitekey 和 Secret key 分别保存到未跟踪的 `.dev.vars` 内的 `TURNSTILE_SITE_KEY` 和 `TURNSTILE_SECRET_KEY`。
- 首次上线还需要一个独立随机的 `AUTH_SECRET`，用安全密码生成器生成至少 32 随机字节并妥善备份。三个值都通过 Worker secrets 注入。丢失或替换 AUTH_SECRET 会导致原有密码失效。不要把密钥放进仓库、前端构建变量或日志。
- 生产构建使用 `npm run build`，输出 `dist-cloudflare`。在确认绑定和密钥后执行以下命令。首次发布时，`.dev.vars` 必须只包含上述三项完整配置。后续无密钥变更时省略 `--secrets-file .dev.vars`。

```powershell
npx.cmd wrangler d1 migrations apply DB --remote -c wrangler.reader.jsonc
npx.cmd wrangler deploy -c wrangler.reader.jsonc --keep-vars --secrets-file .dev.vars
```

## 存储与维护

- 账号与会话由 Worker 管理，登录及注册需要 Turnstile 校验，按 IP 和 Cloudflare 边缘位置限频。客户端预处理密码，服务端使用独立密钥和随机盐再次派生验证值。会话 Cookie 有效期 30 天，登录身份来自服务端查询。
- 账号数据按内部标识隔离。D1 保存增量同步后的当前状态、按日分组的历史页和统计摘要。R2 保存导入词书的不可变版本、旧历史和每日变更快照。内置词书和记忆图作为共享静态文件发布。单个账号状态上限为 1,900,000 字节，另支持最多 30 本自定义词书，每本最多 12 MiB。超出上限时保留本机队列。
- 每 10 分钟清理过期会话，处理最多 8 页超过 7 天的历史及 10 个账号的快照。R2 写入成功并核对长度后才切换历史指针。快照保存学习状态及当时的词书指针，历史事件另行归档。不要手工删除被引用的对象。仍应定期导出完整 JSON 到站外。
- 管理员看板显示账号数、今日上传学习记录人数、归档数量、已备份账号数及单库空间，达到 70% 提醒。请求数、读写配额与 R2 费用请到 Cloudflare 控制台核对。默认没有管理员。站点所有者注册后，从自己登录的浏览器打开 `/api/me` 核对内部 userId，在 D1 控制台仅对自己的 ID 执行 `UPDATE accounts SET admin=1 WHERE user_id='cf:本人UUID';`，刷新后进入仪表盘。不要依据邮箱文本或首个注册顺序授予权限。

## Cloudflare 独立站

[ielts-vocab-reader](https://ielts-vocab-reader.alixiansen1122.workers.dev/) 使用 `wrangler.standalone.jsonc` 和 `dist-spa/`。在仓库根目录运行以下命令来构建和检查，预检不会切换线上流量。

```powershell
npm.cmd run build:standalone
npx.cmd wrangler versions upload --config wrangler.standalone.jsonc --keep-vars --dry-run
```

这个 Worker 只绑定 ASSETS，提供网页和例句。学习数据保存在使用该网址的浏览器中，首次升级会校验旧版 localStorage 记录并写入 IndexedDB，保留旧数据。独立站不提供跨设备云同步。换设备、换浏览器或清理网站数据前，请在仪表盘导出 JSON 备份。下文关于账号和云端的说明适用于绑定 D1 与 R2 的版本。

## 性能测试

[第六阶段性能对比](docs/phase6-performance.md)包含冷启动、搜索、辅助资料和导入的测量方法与结果。使用已安装的 Chrome 运行 `npm.cmd run benchmark` 测试受限环境，运行 `npm.cmd run benchmark -- --native` 测试本机原速。测试使用独立的模拟账号。

## 生成 Windows 便携包

```powershell
npm.cmd run portable
```

命令会生成：

```text
release/word-memory-web-portable.zip
```

将压缩包复制到其他 Windows 电脑并解压，双击 `start-portable.bat` 即可打开网页。目标电脑不需要安装 Node.js。

## 迁移学习数据

同一网址的本机模式会保留原有本地记录。新站账号版需要按文首步骤主动合并。备份、冲突副本和误恢复处理见[学习数据的迁移、同步和恢复](docs/learning-data.md)。

项目文件不包含浏览器中的学习进度。迁移前请进入网页的“仪表盘 > 数据迁移”：

1. 在旧电脑点击“导出备份”，保存 JSON 文件。
2. 将便携包和 JSON 文件复制到新电脑。
3. 启动网页后点击“导入备份”。

备份包含学习进度、收藏、笔记、搜索记录、设置和已导入词书。

## 主要目录

- `src/App.tsx` 组合页面，`src/features/` 包含词表、详情、搜索和仪表盘
- `src/core/` 包含词库、复习调度和变更合并规则
- `src/stores/` 管理界面、设置和学习状态
- `src/services/` 负责本地存储、备份、迁移与同步
- `src/cloudflare/` 为新入口，`worker/reader.js` 负责账号、状态、统计和例句请求
- `src/importWordBook.js`：浏览器端 PDF/Word 词书导入
- `src/offlineTts.js` 使用浏览器语音朗读
- `src/data/`：内置词书及辅助数据
- `scripts/build-portable.ps1`：便携包构建脚本
- `scripts/portable-server.ps1`：Windows 本地静态服务器
