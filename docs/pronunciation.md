# 单词发音与离线使用

进入「设置 → 学习设置 → 单词发音设置」。默认用 Kokoro 美音 Heart 和英音 Emma，阅读页也能切换口音。可试听、调语速（0.6–1.6 倍）、选择连续朗读 1–3 次、设置切词自动播放，以及控制预加载和自动缓存。例句仍用浏览器朗读。没有对应录音的词条（如自建词书中的新词）或录音不可用时，会尝试浏览器语音。

## 离线使用

- 预加载针对当前词和下一词。要整章或整本离线使用，请在「离线发音」选择范围和当前口音或英美双音，再开始下载。中断后继续下载会跳过已保存的文件。
- 在联网状态下打开过新版并下载后，断网重开网站可在离线页搜索、播放本机缓存的公共词汇。此页不展示私人笔记、个人图库或账号信息。
- 发音偏好随账号设置同步。音频缓存在本机当前浏览器和站点内，不会写入个人备份。更换设备或站点需要重新下载。清理发音缓存不会清除学习记录。浏览器清理站点数据或存储空间不足可能导致缓存丢失。
- 也可使用「下载本章离线包」导出包含当前口音录音的独立只读副本。包内若有个人图片，请妥善保管。

## 维护与复核

内置词书 3,673 条，按去掉首尾空白并转为小写的词形去重，共 3,631 个词形、7,262 段 MP3。脚本使用词书校对后的两套音标生成语音。部分音标基于 [Misaki](https://github.com/hexgrad/misaki) 0.9.4 词典修订，见 [许可与修改说明](../public/licenses/misaki.txt)。模型使用 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)，模型和音色库不随网站分发。

1. 使用 Python 3.12，安装 numpy、onnxruntime、miniaudio、lameenc。
2. 仅校验现有录音时运行 `python scripts/generate-kokoro.py --verify`，无需下载模型。此检查用于核实文件和解码情况，发音质量仍需抽听。
3. 如需生成，从 [ONNX 发布页](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1) 取得 kokoro-v1.0.onnx 和 voices-v1.0.bin，连同 kokoro-onnx 0.6.1 安装包中 kokoro_onnx/config.json 放入 .cache/heart/。脚本会核对模型和音色库摘要。
4. 运行 `python scripts/generate-kokoro.py --sample` 生成样本，去掉 --sample 生成全量录音。检查 public/word-audio 与 src/data/word-audio.json，保持二者一起发布。静态托管时先上传录音再更新入口。
5. 完成前端构建后运行 `node scripts/verify-word-audio.mjs`，用 Chrome 测试桌面和手机宽度下的播放、下载、缓存、断网重开及例句朗读。
