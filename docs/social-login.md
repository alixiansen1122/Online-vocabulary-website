# 腾讯版短信、微信网站与 QQ 登录

[项目首页](../README.md) · [微信开放平台](https://open.weixin.qq.com/) · [QQ 互联](https://connect.qq.com/) · [CloudBase 控制台](https://tcb.cloud.tencent.com/)

## 目前进度

短信验证码、微信开放平台和 QQ 各有独立的构建开关，默认关闭。关闭时保留原邮箱入口。学习记录与订阅仍使用原 CloudBase UID，无需迁移。开发测试使用模拟短信与第三方授权，生产启用前还需完成服务商配置。

**已有账号**　用原方式登录并等待同步完成。在「设置 → 登录方式」中验证手机号或绑定微信。绑定后退出，再用新方式登录，核对原收藏、笔记和会员状态。绑定操作不合并已有账号，已绑定其他账号的身份需要先核对归属。

**首次使用**　CloudBase 允许自动创建账号时，可直接用相应身份登录。若返回未绑定，请用邮箱注册或登录后绑定。没有邮箱的账号不显示邮箱密码重置入口。微信采用网站应用扫码方式，不包含公众号网页授权或小程序登录。

## 短信验证码

1. 在[腾讯云短信控制台](https://console.cloud.tencent.com/smsv2)准备国内短信应用、审核通过的签名和验证码模板，核实费用与可用额度。
2. 进入原环境的「身份认证 → 登录方式 → 短信验证码」，配置服务商、短信应用、签名、模板和每日限额。密钥只在服务端或控制台配置。确认短信通道可用并启用手机号登录。
3. 测试构建设 `VITE_SMS_LOGIN=true`，用自己的测试号码检查收码、错误码、绑定后登录和退出。每次真实下发都可能计费。网页重发等待 60 秒，实际限额由短信服务商与 CloudBase 管理。
4. 目前支持中国大陆 +86。未绑定手机号直接验证可能创建新账号。已绑定时只显示尾号，界面不提供覆盖或解绑。

参考[短信验证码登录](https://docs.cloudbase.net/authentication-v2/method/sms-login)和[自定义短信服务商](https://docs.cloudbase.net/authentication-v2/auth/custom-sms-provider)。

## 社交登录配置前准备

1. 确认正式网站的 HTTPS 域名和归属，按各平台的要求完成主体、域名和网站应用审核。CloudBase 默认测试域名不保证通过审核。
2. 将网站域名加入 CloudBase 安全域名和 HTTP 网关跨域设置。站点向 SDK 提交的返回地址是当前网页的协议、主机、端口和路径，首页保留末尾的 `/`。授权需在同一浏览器标签页内完成。
3. 区分网站返回地址与平台的授权回调地址。平台后台按 CloudBase 身份源显示的回调地址或域名填写，实际值可在测试授权页的 `redirect_uri` 参数核对。勿自行拼接环境域名，勿填 QQ 的令牌端点。
4. 继续使用原有 CloudBase 环境和外部用户 UID。关闭凭同名邮箱、手机号自动关联以及复用第三方 ID。未开放自动注册时使用先登录再绑定的流程。已有身份源应核对后复用，避免删除重建。
5. 应用密钥只在平台控制台和服务端配置。不要提交到 Git、写入聊天、浏览器构建变量或命令行历史。

## 微信

在微信开放平台创建或选用已审核的**网站应用**。在 CloudBase「身份认证 → 登录方式 → 微信开放平台登录」配置 AppID 和 AppSecret，核对身份源 ID 为 `wx_open`，按平台要求设置授权回调域名。配置正确后仅在测试构建中设 `VITE_WECHAT_LOGIN=true`。

参考[微信授权登录](https://docs.cloudbase.net/authentication-v2/method/wechat-login)和[账户关联登录](https://docs.cloudbase.net/authentication-v2/auth/account-linking)。

## QQ

QQ 互联使用网站应用的 APP ID 和 APP Key。CloudBase 采用自定义 OAuth 2.0 身份源 `qq`，授权页交给 QQ。独立 HTTP 函数 [reader-qq](../cloudfunctions/reader-qq/index.mjs) 转换 QQ 的令牌和 OpenID 响应。它只请求 `graph.qq.com`，核对令牌所属 APP ID，将当前应用的 OpenID 映射为 `sub`，不读取用户好友、头像或其他资料。

### 首次部署 QQ 适配函数

在 Node.js 24 和已登录的 CloudBase CLI 下，先确认 `ENV_ID` 是目标环境，检查同名函数与路由是否已存在。以下命令只用于首次创建。脚本只打包入口、启动脚本和包说明，无第三方依赖。

```sh
stage=$(node scripts/prepare-cloudbase-qq.mjs)
(cd "$stage" && tcb fn deploy reader-qq -e "$ENV_ID" --httpFn --runtime Nodejs24.11 --deployMode zip --install-dependency false)
tcb gateway route add -e "$ENV_ID" --path /api/reader-qq --target function:reader-qq --path-transmission
```

在函数控制台设置以下环境变量。配置缺失时函数会拒绝请求。网关供 CloudBase 身份服务从服务端调用，无浏览器跨域需要。保留 HTTPS 和限流，关闭请求正文、完整 URL 和授权头的日志记录。

| 函数变量 | 填写内容 |
| --- | --- |
| `QQ_APP_ID` | QQ 互联网站应用的数字 APP ID |
| `QQ_APP_KEY` | 该应用的 APP Key，仅在函数端使用 |
| `QQ_REDIRECT_URI` | QQ 互联登记的完整回调 URL，与授权请求和令牌交换所用值逐字符一致 |
| `QQ_BRIDGE_SECRET` | 单独生成的高强度随机串，至少 32 个字符。仅与下面的 CloudBase 身份源共享 |

### 添加 CloudBase 身份源

在身份认证中使用 OAuth 2.0 身份源。若控制台未提供完整表单，使用 [CloudBase 身份源管理 API](https://docs.cloudbase.net/api-reference/manager/node/identitySources) 的 `AddProvider` 或 `ModifyProvider`。以下地址中的网关域名应替换为已绑定的 HTTPS 域名。

| 配置项 | 值 |
| --- | --- |
| Id / ProviderType | `qq` / `OAUTH` |
| ClientId / ClientSecret | `QQ_APP_ID` / `QQ_BRIDGE_SECRET` |
| Scope / ResponseType | `get_user_info` / `code` |
| RedirectUri | 与 `QQ_REDIRECT_URI` 一致 |
| AuthorizationEndpoint | `https://graph.qq.com/oauth2.0/authorize` |
| TokenEndpoint | `https://网关域名/api/reader-qq/token` |
| TokenEndpointAuthMethod | `CLIENT_SECRET_POST`，表单请求体 |
| UserinfoEndpoint | `https://网关域名/api/reader-qq/userinfo`，GET 携带 Bearer 令牌 |
| ResponseParametersMap.Sub | `sub` |

先核对测试环境授权请求的实际回调地址。授权码只能使用一次。若需要检查错误，只记录阶段与状态码。不要把令牌放入查询参数调用本服务。配置完成后在测试构建中设 `VITE_QQ_LOGIN=true`。

## 测试与发布

在本地用下面的命令验证。测试构建只使用模拟账号与假凭据，严禁上传。浏览器测试拦截所有请求，运行项目锁定的 CloudBase JS SDK 和 PGlite。QQ 服务端测试模拟上游返回，另需用已审核的网站应用完成真实联调。

```sh
node src/socialLogin.test.js
VITE_CLOUDBASE_ENV_ID=local-test-123456 VITE_CLOUDBASE_REGION=ap-shanghai \
VITE_CLOUDBASE_PUBLISHABLE_KEY=local-publishable-fixture \
VITE_QQ_LOGIN=true VITE_WECHAT_LOGIN=true VITE_SMS_LOGIN=true npm run build -- --outDir .cache/social/build
VERIFY_DIST=.cache/social/build VERIFY_SOCIAL=only VERIFY_SMS=1 node scripts/verify-tencent.mjs
```

1. 在登记过的测试域名分别检查扫码成功、取消、过期、返回上一页、刷新、退出及不保持登录。检查 URL 不再包含授权码。重复、跨标签页和跨账号回调应被拒绝。
2. 用测试邮箱绑定后，换设备以第三方身份登录，核对同一个 UID、收藏和会员状态。再用另一个账号验证隔离。禁止用真实用户记录做合并实验。
3. 通过测试的平台才启用对应的生产构建开关。保留现有生产环境其他配置，重新构建并发布。回退时单独关闭对应的构建开关，保留身份源和用户数据。已有纯第三方账号需先安排替代登录方式。
