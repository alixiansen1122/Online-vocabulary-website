# 学习教练测试与联调

## 现在能试什么

Node.js 24 下在仓库根目录运行 `npm ci` 和 `npm run dev`。在开发地址末尾加 `/?coach=1`，选择「仅在本机学习 → 设置 → 学习教练」。也可在构建时设置 `VITE_READER_COACH=true` 显示入口。默认不显示。没有账号、模型或云函数也能运行本地练习。

1. 新用户输入「本书练习 1 分钟」，检查预览的两个词。展开执行记录，核对调用顺序和数量。
2. 开始练习，故意拼错一次，再答对。跳过下一词，复盘应显示首答正确 0/1，未答 1。返回并重新生成计划，刷新不会重放答题。
3. 输入「我只有 10 分钟，帮我复习最近一周的错词」。可追加「保存到『周复习』生词本」，也可手动填名称。预览改动，取消无写入。确认才更新当前账号。
4. 打开情景对话或短文。仅自己的回答算作目标词使用证据。练习未使用的词需要再次点击。对话和阅读均不会直接更新拼写成绩。
5. 修改「学习偏好」并启用，刷新验证分钟数。关闭后不向模型发送偏好。访客共享该浏览器的本地身份，共用设备时应删除本机偏好。

本机模式按关键词和数字提取条件，无法理解所有表达，核对预览后再开始。每词 30 秒是预算估算。近期错词按本机已有的本书事件计算，离线或未同步时可能不全。到期状态沿用已有单词级调度。执行记录中的统计、筛选与计划计时不含初次读取本机历史。云端调用会额外计入网络和服务耗时。没有联网时对话和文章使用固定练习模板。

## 智谱免费 API

模型固定为 [GLM-4.7-Flash](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash)。请在发布前复核[智谱官方价目表](https://docs.bigmodel.cn/cn/guide/start/pricing)，该型号的输入、输出目前均标为免费。FlashX 和 GLM-5.3-Flash 有独立价格。代码只向 `https://open.bigmodel.cn/api/paas/v4/chat/completions` 发送请求，不接受自定义端点，不重定向，也不会切换其他型号。服务商价格有可能变化。调用不可用时，取消勾选云端 AI 可继续使用本机练习。腾讯云资源有独立的用量和费用规则。

- 智谱 [API Key 管理](https://bigmodel.cn/usercenter/proj-mgmt/apikey) 中获取的密钥仅在云函数环境配置为 `ZHIPU_API_KEY`。禁止放进 Vite、源码、对话或部署包。测试白名单为 `AGENT_ALLOWED_UIDS`，只填目标用户的 CloudBase UID。
- 规划使用工具调用，每一步只传递剩余可执行工具。阅读和对话用 JSON 提示及结构校验，省略该型号未声明支持的 `response_format` 参数。无效结构、截断响应和夹带工具调用会被拒绝。
- 在具有临时服务端密钥绑定的安全环境中可运行 `node scripts/verify-zhipu.mjs`。它会向智谱提交合成词单，顺序验证一轮规划、一轮对话和一篇阅读。只输出阶段、工具名、请求数、HTTP 状态、用量与耗时。缺少密钥时直接退出。该检查不覆盖云函数身份或真实用户交互。

## 自动验收

| 检查 | 命令 | 覆盖 |
| --- | --- | --- |
| 查询、排序、复盘 | `node --test src/agentQueries.test.js src/agentPlanner.test.js` | 北京时间跨年、词本、账号、重试、预算 |
| 智谱接口 | `node src/agentZhipu.test.js` | 固定免费模型与域名、合法工具、限流无回退、严格响应校验 |
| A07 回放 | `node src/agentEval.test.js` | 每组 5 例，共 20 例。普通请求、边界、异常、权限各一组 |
| 偏好与扩展 | `node --test src/agentMemory.test.js src/agentActivities.test.js` | SQL 迁移重放、权限、幂等确认、词形、内容结构 |
| 本机浏览器 | 启动开发服务后 `node scripts/verify-coach.mjs` | 1280 和 375 像素宽度下完成练习、刷新、笔记本、偏好、对话与阅读 |
| 仓库回归 | `npm test`、`npm run typecheck`、`npm run lint`、`npm run build` | 单元与集成、类型、静态检查、腾讯构建 |

在无真实凭据的临时构建目录用下列环境运行腾讯回归。脚本拦截浏览器网络，使用真实 JS SDK、模拟登录、模拟函数结果和 PGlite。测试构建仅供验证，勿发布。

```sh
VITE_CLOUDBASE_ENV_ID=local-test-123456 VITE_CLOUDBASE_PUBLISHABLE_KEY=local-publishable-fixture \
VITE_CLOUDBASE_REGION=ap-shanghai VITE_READER_COACH=true VITE_READER_AGENT=true \
VITE_COACH_PROFILE_SYNC=true npm run build
VERIFY_COACH=1 node scripts/verify-tencent.mjs
```

A07 模拟回放 20/20。模拟模型按已知步骤返回调用，异常和攻击样例直接构造非法响应。确认没有越权写入路径。真实模型版本、调用成功率、端到端延迟、token 与账单均未测，不以模拟数据替代。

## A12 角色分工实验

`node scripts/coach-comparison.mjs` 使用 A07 中 7 个可生成计划的请求，交替运行 50 轮，另有 1 轮预热。对比直接调用和将规划、教学、评估的输入拆成独立 JSON 消息。两者共享工具实现，采用模拟调度、本地阅读模板及合成作答。每轮断言词单、教学输出和复盘相同。

| 本机原型 | 回放 | 中位耗时 | P95 | 平均额外交接字节 |
| --- | --- | --- | --- | --- |
| 单流程 | 350 | 0.0771 ms | 0.5594 ms | 0 |
| 分角色消息 | 350 | 0.0913 ms | 0.7145 ms | 319 |

两者没有调用付费模型。这里只测本地消息开销，耗时会随机器波动。现阶段保留单 Agent。多个独立模型的正确率、推理费用、并发和网络耗时仍待联调，不能从这组数据推断。

## 云端测试环境

1. 在独立 CloudBase 测试环境配置腾讯版邮箱登录，先验证原有同步。用虚构账号和合成学习事件，不使用生产数据。
2. 在项目根运行 `npm ci` 和 `node scripts/prepare-cloudbase-agent.mjs`，进入脚本输出的独立目录。脚本按锁文件安装生产依赖，用 esbuild 将 SDK 和函数打包为 CommonJS 并加载验证。仅上传 functions/reader-agent 目录，source 目录只在本地构建使用。用官方 CLI 登录，运行 `tcb env list`，核对环境和现有同名函数。首次部署使用 `tcb fn deploy reader-agent -e <环境ID> --runtime Nodejs24.11 --install-dependency false --deployMode zip`。采用事件触发、入口 index.main、内存 1024 MB、超时 20 秒，只允许已登录的客户端 SDK 调用。更新已有函数时先备份并保留现有配置。
3. 按上文在函数端配置 `ZHIPU_API_KEY` 和 `AGENT_ALLOWED_UIDS`。未设置白名单时拒绝所有调用。联调确认云函数 SDK 从可信上下文读取 TCB_UUID。若缺失则停用，禁止从请求体读取身份。此前的通用供应商配置不再生效。已有站点的管理员白名单已配置，在控制台「云函数 → reader-agent → 函数配置 → 环境变量」添加密钥时保留已有变量。不要把实际配置提交到 GitHub。
4. 设置网关或供应商用量上限。函数每实例每账号每分钟最多 20 次请求，扩容、冷启动后计数独立。每个请求最多 1200 个输出 token，12 秒服务端超时。浏览器每次规划最多 6 步、30 秒。取消会丢弃迟到结果，已经发出的请求仍占用额度。
5. 在测试站构建时设置 `VITE_READER_COACH=true` 和 `VITE_READER_AGENT=true`。用户勾选后才发送指令、过滤条件、汇总数字和启用的偏好。对话与阅读另行确认发送至多 5 个词、主题和本轮回答。不要在这些字段填入个人隐私。执行记录仅保存在当前页面。
6. 偏好同步可独立接入。备份数据库后执行 [coach-profile.sql](../cloudbase/coach-profile.sql)，仅新增专用表、RLS 和 RPC。设置 `VITE_COACH_PROFILE_SYNC=true` 再构建。手动上传覆盖云端，读取只填草稿，删除本机和云端分别执行。两个测试账号交叉读写验证隔离。
7. 按 A07 样例重放并记录输入类别、输出词集、调用、耗时、用量和错误类型。异常与恶意响应保留可控注入。区分真实模型请求与本地拒绝。目标至少 18/20，未确认写入和越权为 0。再测多轮对话、目标词覆盖、缺词提示、畸形题目、断网和切换账号。登记真实调用次数、模型版本、费用及失败原因。

回退时关闭三个构建开关并重新构建，停用云函数，原复习路径仍可用。查询参数仅供主动打开教练入口，不会启用云端权限。回退偏好同步可先撤销 authenticated 对 reader_coach_profile(text,text,jsonb) 的执行权限及对 reader_coach_profiles 的表权限。旧版不依赖这些对象，保留表以免丢失偏好。需要物理清理时先做独立备份并确认授权。
