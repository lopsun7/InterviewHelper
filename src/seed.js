export const SEED = `# 自我介绍
@ self introduction, tell me about yourself, 介绍一下你自己, 背景, 简历
- 圣塔克拉拉大学 CS 硕士，2025 年 12 月毕业
- 北京翔翔科技做后端，多租户物流平台，Java / Spring Cloud / Kafka / Redis
- Timeless Commerce 做 AI 工程，主导 TimmySalesChamp，生产环境的 AI 客服 + 销售助手
- 找 Bay Area 的后端 SDE 和 AI Agent 方向
- 差异点是能把 LLM 系统真跑到生产：异步链路、可观测性、成本和稳定性

# TimmySalesChamp 项目
@ 项目介绍, 你的项目, architecture, 系统设计, timmy, 主要负责什么
- 跨境电商的 AI 客服与销售助手，接了 WeCom 和 Telegram 两个渠道
- 渠道适配层做协议归一化，统一转成内部消息模型再进主流程
- 主流程 LangGraph 编排，带 checkpoint，对话可中断恢复
- 模型路由：简单意图走小模型，复杂销售场景升级大模型，兼顾延迟和成本
- 可观测性 Prometheus + OpenTelemetry，关键指标是首 token 延迟和工具调用成功率

# 幂等设计
@ idempotency, 重复消息, 消息去重, exactly once, 幂等, 重试
- 消息侧：渠道回调会重推，(channel, message_id) 做唯一键，Redis SETNX 去重窗口
- 业务侧：写库带唯一索引，冲突当作已处理直接返回，不抛错
- 工具调用侧：每次调用生成 request_id，下游按 request_id 缓存结果
- 核心是"写操作可重放"，不是"保证只投递一次"，网络层做不到 exactly once

# Kafka 消息语义
@ kafka, 消息队列, offset, at least once, 消息丢失, 重复消费, 顺序
- 生产端 acks=all + retries，开 enable.idempotence 防止重试产生重复
- 消费端手动提交 offset，处理成功再提交，拿到 at-least-once
- exactly-once 靠下游幂等兜底，不靠 Kafka 事务，成本太高
- 顺序性：同一订单用订单号做 partition key，保证单分区有序

# Redis 分布式锁
@ redis, 分布式锁, redlock, 并发, lock, 缓存
- SET key value NX PX，value 用随机 token
- 释放用 Lua 脚本比对 token 再删，避免删掉别人的锁
- 看门狗续期，业务没跑完不让锁过期
- 我们是单实例 Redis，可用性要求没到必须上 Redlock，就没上

# 熔断降级
@ 熔断, circuit breaker, 降级, resilience4j, 超时, 限流, 容错
- Resilience4j，对 LLM 调用和外部 API 都加熔断
- 滑动窗口失败率超 50% 打开，半开放少量探测流量
- 降级：大模型不可用降小模型，都挂了回退规则模板 + 转人工
- 超时比熔断更重要，没有超时熔断也救不了线程池被拖死

# 可观测性
@ observability, prometheus, grafana, 监控, 指标, trace, slo, 告警
- 指标 Prometheus，链路 OpenTelemetry，日志结构化
- 业务指标比系统指标重要：意图识别准确率、工具调用成功率、人工接管率
- SLO 定在首响应 P95 3 秒，错误预算按月算
- 只对症状告警，不对原因告警，否则半夜全是噪音

# 反问面试官
@ 提问, 你有什么问题吗, questions for us, 反问
- 这个岗位上线后前三个月最重要的产出是什么？
- 团队现在最大的技术债在哪块？
- 代码从提交到上生产大概多久？
- 团队怎么看 AI 工具在日常开发里的位置？
`;
