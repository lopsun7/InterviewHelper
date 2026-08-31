export const config = { runtime: "edge" };

const PROMPT = (question, context) => `候选人正在面试后端 / AI 工程岗位。面试官刚说的话（语音转写，可能有错别字）：
"""${question}"""

候选人自己准备的笔记里最相关的部分：
"""${context || "（没有匹配到相关笔记）"}"""

请判断面试官在问什么，给出候选人可以立刻照着口述的要点。

要求：
- 最多 5 条，每条一行，以 - 开头，每条不超过 30 字
- 中文，技术名词保留英文
- 事实只能来自笔记。笔记里没有依据、你自己补充的内容，行尾必须加"（推测）"
- 如果面试官只是寒暄或没在提问，输出一条 - 不是提问，接着聊
- 只输出要点，没有开场白和解释`;

export default async function handler(req) {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const gate = process.env.ACCESS_CODE;
  if (gate && req.headers.get("x-access-code") !== gate) {
    return new Response("Unauthorized", { status: 401 });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return new Response("Missing ANTHROPIC_API_KEY", { status: 500 });
  }

  let body;
  try {
    body = await req.json();
  } catch (e) {
    return new Response("Bad request", { status: 400 });
  }

  const question = String(body.question || "").slice(0, 1200);
  const context = String(body.context || "").slice(0, 12000);
  if (!question.trim()) return new Response("Empty question", { status: 400 });

  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.MODEL || "claude-sonnet-5",
      max_tokens: 400,
      stream: true,
      messages: [{ role: "user", content: PROMPT(question, context) }],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    return new Response(detail.slice(0, 500) || "Upstream error", {
      status: upstream.status || 502,
    });
  }

  return new Response(upstream.body, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
