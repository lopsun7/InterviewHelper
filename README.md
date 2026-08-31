# 面试助手

手机网页，听到面试官的问题后从你的笔记里生成可以直接口述的要点。

本地 BM25 检索先挑出最相关的 3 条笔记，只把这些发给模型，所以 prompt 很小、响应快。回答是流式的，第一行通常 1 秒内出现。

## 部署

### 1. 推到 GitHub

```bash
cd interview-copilot
git init
git add .
git commit -m "init"
git remote add origin git@github.com:<你的用户名>/interview-copilot.git
git push -u origin main
```

`.gitignore` 已经排除了 `.env`，key 不会进仓库。

### 2. 导入 Vercel

vercel.com → Add New → Project → 选这个仓库。框架会自动识别成 Vite，构建配置不用改，直接 Deploy。

### 3. 配置环境变量

Vercel 项目页 → Settings → Environment Variables，加三条：

| Name | Value |
| --- | --- |
| `ANTHROPIC_API_KEY` | 你在 console.anthropic.com 生成的 key |
| `ACCESS_CODE` | 自己设一串字符，别人猜不到就行 |
| `MODEL` | `claude-sonnet-5`（可选，不填就是这个默认值） |

**加完必须重新部署一次**，Deployments → 最新那条 → 右侧菜单 → Redeploy。环境变量不会自动应用到已有部署。

### 4. 手机上打开

访问 `https://<项目名>.vercel.app`，进「笔记」页填一次访问码，保存。之后存在浏览器里，不用每次输。

加到主屏：Safari 分享按钮 → 添加到主屏幕；Chrome 三点菜单 → 添加到主屏幕。

## 为什么要访问码

Vercel 部署是公网可访问的。没有这道门，任何知道 URL 的人都能调你的 API 花你的钱。`ACCESS_CODE` 只是一层很薄的防护，够挡住扫描器和路人，别拿它当真正的鉴权。

如果不想要这层，把 Vercel 里的 `ACCESS_CODE` 删掉即可，代码会跳过校验。

## 本地跑

```bash
npm install
cp .env.example .env.local   # 填进你的 key
npx vercel dev               # 用这个，不要用 npm run dev
```

`npm run dev` 只起前端，`/api/ask` 会 404。Serverless 函数需要 `vercel dev`。

## 笔记格式

```
# 幂等设计
@ idempotency, 重复消息, 消息去重, 幂等, 重试
- 消息侧：(channel, message_id) 做唯一键，Redis SETNX 去重窗口
- 业务侧：写库带唯一索引，冲突当作已处理直接返回
```

`#` 开头是标题，`@` 开头那行放同义词。面试官不会用你的标题原话提问，**同义词的覆盖度基本决定了整个工具能不能用**。准备每张卡的时候多花三十秒想"这个知识点还能被怎么问"，比多写两条内容有用。

Notion 导出的 Markdown 可以直接粘。笔记存在浏览器 localStorage，换设备要重新贴。

## 关于「推测」标记

模型被要求：笔记里没有依据、自己补充的内容，行尾加「（推测）」。界面上这些条目会变灰并打橙色标签。

这不是装饰。AI 很容易顺着上下文替你编造项目细节——比如给你的项目安一个你没做过的方案。你在电话里顺口说出去，面试官追问两层就穿了。**灰色的条目只能当思路提示，不能当事实讲。**

## 换模型

`MODEL` 环境变量可改。如果觉得还不够快，试试更小的模型——这个任务是"从给定笔记里挑要点"，不需要多强的推理。改完记得 Redeploy。

## 已知限制

- **iOS Safari 的语音识别不支持 `continuous`**，通常听一句就断。iPhone 上大概率要靠打字输入关键词触发，这条路径建议提前练一遍。
- Android Chrome 的语音识别正常。
- 浏览器麦克风听不到电话另一头。手机开免提放旁边，或者用另一台设备接电话。
- 同一台手机既打电话又开网页，切前后台时麦克风占用会出问题，尽量分开两台设备。
