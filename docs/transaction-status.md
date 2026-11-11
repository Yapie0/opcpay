# 查询订单支付状态

适用于 `opcpay >= 0.3.5` 的完整类型支持；原有 `transactionQuery(body)` 调用方式保持不变。接口是否开放以 `capabilities().capabilities.transaction_query` 为准。

## 接口与身份

`POST https://ai6666.com/opcpay/api/pay/v1/transactions/query`

只在服务端使用项目 API Key，沿用创建购买入口时保存的 `user_id` 和 `idempotency_key`。用户 ID 必须取当前服务端登录身份，不允许客户端任意指定用户；本接口只能读取该 Key 所属项目、该用户和该业务编号的购买记录，不接受任意支付宝订单号或项目 ID。

```js
import { opcpay } from 'opcpay';
const pay = new opcpay(); // 从服务端环境变量 opcpay_api_key 读取
const capabilities = await pay.capabilities();
if (!capabilities.capabilities.transaction_query) {
  throw new Error('当前项目暂未开放订单支付状态查询');
}

const transaction = await pay.transactionQuery({
  user_id: 'user-123', // 实际接入时取服务端已认证的用户
  idempotency_key: 'purchase-20261112-001', // 原购买业务编号，不能每次查询换号
});
console.log(transaction.status, transaction.checked_at);
```

也可以直接调用 HTTP 接口（先在服务端配置环境变量，勿将真实 Key 写入命令或日志）：

```bash
curl --request POST 'https://ai6666.com/opcpay/api/pay/v1/transactions/query' \
  --header "Authorization: Bearer ${opcpay_api_key}" \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"user-123","idempotency_key":"purchase-20261112-001"}'
```

请求体仅接受两个必填字符串字段：

| 字段 | 含义 |
| --- | --- |
| `user_id` | 原购买用户 ID，1–128 字符，无首尾空白 |
| `idempotency_key` | 原购买业务编号，1–128 字符，无首尾空白 |

## 状态和返回字段

| `status` | 含义 | 处理 |
| --- | --- | --- |
| `PAID` | 最近一次验签核验为已支付 | 显示已支付；服务交付仍按实际权益/核销校验 |
| `PENDING` | 最近一次核验为待支付 | 保留原购买编号和入口，按需继续查询 |
| `REFUNDED` | 最近一次核验为已退款 | 展示已退款；不要把它当作本接口执行了退款 |
| `UNKNOWN` | 尚无可确认的单笔付款证据 | 保持待确认，不能据此判定未支付或重新创建订单 |

成功返回以下九个字段；时间为日期时间字符串，允许为空的字段返回 `null`：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `project_id` | string | Key 所属项目 |
| `user_id` | string | 原购买用户 |
| `idempotency_key` | string | 原购买业务编号 |
| `status` | 四种状态之一 | 后台最近保存的核验结果 |
| `trade_no` | string 或 null | 支付宝订单号；缺少可确认订单号时为空 |
| `checked_at` | string 或 null | 实际核验时间，无证据时为空 |
| `status_source` | string 或 null | 核验证据来源，无证据时为空 |
| `created_at` | string | 购买记录创建时间 |
| `fetched_at` | string | 本次接口读取时间，不是付款或核验时间 |

```json
{
  "project_id": "opc_example",
  "user_id": "user-123",
  "idempotency_key": "purchase-20261112-001",
  "status": "PAID",
  "trade_no": "202611120000000000000001",
  "checked_at": "2026-11-12T01:00:00Z",
  "status_source": "ALIPAY_PURCHASE_QUERY_V3",
  "created_at": "2026-11-12T00:59:00Z",
  "fetched_at": "2026-11-12T01:00:10Z"
}
```

无确认结果时可能返回 `UNKNOWN`，`trade_no`、`checked_at`、`status_source` 为 `null`。HTTP 200 只代表查询成功，不代表已支付。

## 更新时效和轮询

本接口只读取后台已经保存的验签结果，不会同步向支付宝强制查单，也不会创建支付、发放权益、核销或退款。

- 新购买记录通常约 5 秒后开始后台查询，不保证 5 秒内获得确认。
- 待支付或未知状态监测至创建后 48 小时。
- 已支付记录约每 6 小时继续监测退款，至创建后 30 天。
- 监测期限结束后保留最后状态。停止监测不是订单自动取消，也不保证随后状态仍实时更新。
- 建议应用至少间隔 15 秒查询。以 `checked_at` 判断结果时效，不能用不断更新的 `fetched_at` 伪装实时核验。

## 三种查询的区别

- `purchaseQuery(userId, idempotencyKey)`：恢复原购买入口记录。`READY`、扫码或回跳都不是某笔订单已付款的证据。
- `transactionQuery({user_id, idempotency_key})`：读取某笔购买的最近验签支付状态。不能靠额度增加反推某笔成交。
- `access(userId)` / `consume(...)`：决定是否有权使用服务、是否确认核销成功。支付状态不替代权益与交付幂等。

权益/核销通知不等于逐笔支付成功通知。目前没有支付成功 webhook；交易列表、退款和对账方法仍未开放，返回 501。

## 错误与排障

SDK 抛出 `opcpayError`，可读取 `status`、`code`、`requestId`、`retryable`。保留原用户和购买编号排查，不换号重新支付。

| HTTP | 说明 |
| --- | --- |
| 400 | 参数缺失、不合法、格式错误或传入额外字段 |
| 401 | 缺少、失效或已撤销的 API Key |
| 403 | 账号停用、受限或无权限 |
| 404 | 找不到该项目、用户和购买编号对应记录；不泄露其他项目数据 |
| 429 | 每凭证限流；降低频率并按退避重试 |
| 5xx | 暂时无法完成查询，不据此推断订单支付结果 |

当前每个凭证 120 次/分钟的通用限流仍适用。官方完整契约：[接入文档](https://ai6666.com/opcpay/docs/)、[OpenAPI](https://ai6666.com/opcpay/api/v1/pay/developer/openapi.json)。
