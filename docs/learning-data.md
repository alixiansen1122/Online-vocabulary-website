# 学习数据的迁移、同步和恢复

## 首次打开

新版本在原网站、原浏览器中首次打开时迁移旧版数据。不同域名、端口、浏览器配置文件和无痕窗口各自有独立的浏览器存储。共享电脑的旧版缓存没有账号标识，首次升级时请使用原学习账号。迁移后每个账号使用独立的 IndexedDB 数据库。

1. 读取旧版学习状态 `offline_vocab_reader_v1` 和待传事件 `word-memory-study-events-v1`。原始内容和旧版同步标记保留在 localStorage。
2. 检查记录和词书结构。在同一个事务内写入各表、回读比对并标记迁移完成。失败时回滚。迁移成功后，重新打开页面不会重复导入旧队列。
3. 首次连接云端时合并未上传的操作。旧版没有待传标记时，优先使用云端设置，同时补回旧版独有的学习记录。已由新版取消的收藏不会从旧缓存恢复。
4. 收藏、笔记、学习进度等按记录更新。自定义词书以整本为单位保存，避免拆散章节与词条 ID。每次编辑和待同步变更一起写入 IndexedDB。在提交前暂存单次编辑，提交后清理，快速刷新时可重放。

## 云端同步

- 需要一同发布新版页面和 API。D1 沿用现有表，在 `user_states.state_json` 的 `_sync` 中记录设备写入序号、收藏变更时间和写入标识。不需要清表或重建数据库。
- 客户端按顺序发送变更。版本不匹配时接口返回 409，客户端重新读取并合并。服务器成功写入后即使响应丢失，客户端也能根据设备序号确认已处理的拼写尝试。统计事件仍由 D1 主键去重。
- 新版单次最多同步 500 个变更，统计事件每批最多 100 条。接口保留 30 本自定义词书、单本 12 MiB、状态 4 MiB 的应用层上限。存储服务本身还可能有更低的限制。写入失败时不清空队列，仪表盘可查看状态和重试。
- R2 先写入版本化对象，再在 D1 同一事务中校验版本、切换词书引用。若对象暂时不可读，暂停读取整份云端状态，防止把缺失的词书当作删除。旧版对象和竞争失败的暂存对象保留，需在确认无引用及备份需求后单独治理存储容量。
- 同一条笔记并发修改时保留冲突副本。查看“仪表盘 → 数据迁移 → 导出备份”生成的 JSON，`data.notes[单词ID]` 为当前笔记，`data.noteConflicts[单词ID]` 保存副本，`plainText` 可直接阅读。可将需要保留的文字复制回该单词的笔记。
- 已打开的页面在断网时仍可继续学习和编辑，联网后重试。完全离线时重新打开网站仍受原有页面缓存策略限制。

## 备份与误恢复

仍使用 `word-memory-web-backup` 第 1 版 JSON。恢复前检查文件结构，缺失的字段沿用本机值。导入前的状态保存在当前浏览器 IndexedDB 的 `recovery` 表，键为 `before-restore:` 加操作编号。首次迁移的副本键为 `legacy`。

发生误恢复时，先用仪表盘导出当前状态。可以在该网站浏览器开发者工具的“应用 → IndexedDB”中找到本账号对应的 `vocabulary-v2:` 数据库，查看 `recovery` 表。以下脚本只读取指定的恢复点，并下载一个兼容备份。把前两行替换为对应的完整数据库名和恢复点键，再在该网站的控制台运行。

```js
const databaseName = "填写现有数据库的完整名称"
const recoveryKey = "legacy"
if (!(await indexedDB.databases()).some(item => item.name === databaseName)) throw Error("找不到该数据库")
const db = await new Promise((resolve, reject) => {
  const request = indexedDB.open(databaseName)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
const data = await new Promise((resolve, reject) => {
  const request = db.transaction("recovery").objectStore("recovery").get(recoveryKey)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
db.close()
if (!data) throw Error("找不到该恢复点")
const payload = { format: "word-memory-web-backup", version: 1, exportedAt: new Date().toISOString(), data }
const link = document.createElement("a")
link.href = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }))
link.download = "learning-recovery.json"
link.click()
setTimeout(() => URL.revokeObjectURL(link.href), 10000)
```

核对文件后使用原来的“导入备份”功能恢复。恢复点仅存在当前浏览器。清除网站数据、更换设备、重装浏览器前，请保留单独的 JSON 文件。浏览器禁用存储、存储空间耗尽或设备损坏时，未传到云端的变更仍有丢失风险。

## 验证

使用 Node.js 24，运行 `npm test`、`npm run typecheck`、`npm run lint` 和 `npm run build`。迁移测试使用独立的 fake-indexeddb 实例，同步测试执行内存 SQLite 上的真实 SQL 并模拟 R2 对象操作，均不连接生产账号。
