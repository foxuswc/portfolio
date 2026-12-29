# Scene Atlas · 创作参考工作台

面向短剧创作者的剧本意图、参考图库和分镜编辑工作台。Node.js 20+ 运行 `npm start`，测试运行 `npm test`。

## 本地与部署

Render 使用 Node Web Service，构建命令 `npm install`，启动命令 `npm start`，健康检查 `/healthz`。应用读取 Render 的 PORT。

不配置密钥时，剧本解析、参考匹配和分镜建议使用本地规则。内置图片为原创 AI 场景示意。用户导入的视频及分镜保存在浏览器 IndexedDB 或 localStorage，清除浏览器数据可能导致丢失。分镜支持 JSON 导入导出，视频文件本身不随 JSON 导出。

## 可选视觉分析

管理员在 Render 的 Environment 中设置：

- `OPENAI_API_KEY`：OpenAI Platform API 密钥，仅服务端使用。
- `AI_ACCESS_TOKEN`：自行生成的至少 16 字符随机访问令牌，用于限制付费接口访问。
- `OPENAI_VISION_MODEL`：可选，默认 gpt-4o-mini，需支持图像输入。
- `OPENAI_MODEL`：可选，文本模型，默认 gpt-4o-mini。

配置后部署。用户在导入视频时选择起止时间，点击 AI 分析并授权，输入工作台访问令牌。已保存的本地视频也可从精选参考中分析。浏览器从片段抽取 4 帧，经服务端发送至 OpenAI，结果需人工核对后应用。令牌仅保留在页面内存。不会上传完整视频或音轨，抽帧不能识别完整动作、语音或精确镜头运动。

接口限制帧数、大小、并发及每小时调用次数。限制为单实例内存计数，生产使用应增加持久化配额、身份认证及审计。API 调用可能产生费用。

## 参考

OpenAI 图像输入文档 https://developers.openai.com/api/docs/guides/images-vision

## 素材与时间轴

参考图库可按来源和收藏状态筛选。本地视频参考支持编辑名称、标签、描述、景别和片段起止时间，保存时更新缩略图。分镜支持逐镜头设置时长，自动计算累计时间，时长随 JSON 方案导出。
