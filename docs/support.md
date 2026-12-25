# 赞助、学习手记与外观

腾讯版先部署 cloudbase/studio.sql，再执行 cloudbase/support.sql。登记和授权由 reader_support 函数管理，运营权限沿用 studio_operators。可重复执行迁移，既有月目标保留。其他站点不需要此迁移。

## 核对与授权

1. 登录用户在学习中心的「赞助」里查看收款码，付款后登记渠道、日期、金额和交易单号后六位。仅登记最近 90 天的付款，24 小时最多提交五次。未选择公开的昵称和寄语不会保存。
2. 打开「学习中心 → 运营管理 → 赞助与永久支持者」。手动比对收款平台的实际入账和账号，检查昵称和寄语。尾号无法唯一证明付款人身份，有疑问先不要通过。爱发电订单还需匹配已同步的日期、金额、尾号。
3. 微信和支付宝人工确认后累计，爱发电自动计入，按北京时间统计金额和笔数。相同日期、渠道、尾号、金额不能重复核实。月目标默认 100 元，可在后台调整。感谢墙展示最近 60 条自愿公开的记录，用户可在赞助页取消公开。
4. 点「授予永久支持者」并确认，用户刷新后可见学习中心徽章和金色年轮模板。没有最低赞助门槛和到期日。误核实可作废，误授权需单独撤销。不得将未支付记录作为真实赞助录入。

## 使用与验证

学习中心的「打卡」使用本地统计与腾讯站固定二维码，不会自动向外发送图片。若更换域名，同时更新 Journal.jsx 的 site。浏览词次按每日单词去重，跨日可重复。本年度按自然年统计。主题色跟随账号，字体与背景文件保留在同一浏览器的 IndexedDB 内，清理网站数据会移除它们。

- node scripts/verify-support.mjs 在隔离的 PostgreSQL 引擎上验证权限和登记流程。
- scripts/verify-tencent.mjs 使用模拟登录和本地数据库，需测试构建。
- node scripts/verify-journal.mjs 在腾讯正式构建后使用独立访客会话测试，默认用 Edge。

## 爱发电

入口 https://ifdian.net/a/ciyaQWQ 。登录后进入赞助、运营管理或刷新进度会调用 reader-afdian。全站每分钟至多查一次，空闲期间不轮询。失败时保留上次统计，检查上次同步时间。只统计成功的常规非零赞助，按 total_amount 计，按平台付款时间、创建时间、订单号日期依次回退。只存订单号摘要、尾号、日期和分。退款需单独人工对账，登记作废不会删除平台流水。不要将同笔爱发电赞助另按微信或支付宝登记。

云函数为 CloudBase V2 事件函数 Nodejs24.11，入口 index.main，目录 cloudbase/afdian。配置 AF_USER、AF_TOKEN、AF_ENV、AF_PUBLIC 和随机 32 字节十六进制 AF_KEY。af_config.singleton=true 的 digest 存 AF_KEY 文本的 SHA-256 字节。只在后端配置，重新发布时保留环境变量。用 {"action":"sync"} 测试，返回 synced 或 cached。测试脚本为 scripts/verify-afdian.mjs、scripts/verify-support.mjs 和 scripts/verify-tencent.mjs。
