# Scene Atlas · 创作参考工作台
面向短剧创作者的剧本意图、参考筛选与可编辑分镜演示。

## 运行
Node.js 20+
```bash
npm start
```
访问 http://localhost:3000 。无需安装依赖。

## 演示范围
内置六条原创文字与 SVG 示意参考，支持意图解析、筛选排序、示意预览、分镜编辑、本地保存与 JSON 导出。默认采用本地规则解析和模板建议，示意图不是真实影视片段，也未接入视频语义检索。数据保存在浏览器本地。

## 可选 AI
在服务端设置 OPENAI_API_KEY 可启用剧本解析与分镜建议的模型调用。可选 OPENAI_MODEL，默认 gpt-4o-mini。密钥只存服务端环境变量。请求会发送剧本文本和所选参考描述给 OpenAI。失败时使用本地规则。

## Render
创建 Node Web Service，构建命令 `npm install`，启动命令 `npm start`，健康检查路径 `/healthz`。服务使用 Render 注入的 PORT。可选在环境变量中设置密钥。
