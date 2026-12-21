# 背单词网页

基于 React、Vinext 和 Cloudflare 的网页词汇学习工具，支持词书浏览、搜索、发音、收藏、学习进度、笔记以及 PDF/Word 词书导入。

## 本地开发

建议使用 Node.js 24。运行 `npm.cmd test` 执行测试，`npm.cmd run typecheck` 检查 TypeScript 模块。

```powershell
npm.cmd install
npm.cmd run dev
```

## 构建网页

```powershell
npm.cmd run build
npm.cmd run preview
```

构建产物位于 `dist/`。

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

升级后，原浏览器中的学习数据会自动迁移至按账号区分的 IndexedDB。旧版缓存保留。备份、冲突副本和误恢复处理见[学习数据的迁移、同步和恢复](docs/learning-data.md)。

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
- `app/api/` 处理状态、学习统计和例句请求
- `src/importWordBook.js`：浏览器端 PDF/Word 词书导入
- `src/offlineTts.js` 使用浏览器语音朗读
- `src/data/`：内置词书及辅助数据
- `scripts/build-portable.ps1`：便携包构建脚本
- `scripts/portable-server.ps1`：Windows 本地静态服务器
