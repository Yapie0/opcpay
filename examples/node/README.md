# 网页接入示例

需要 Node.js 22.13+。在本目录运行：

```bash
cp .env.example .env
npm ci
npm start
```

打开 http://localhost:3000，输入示例密码 `local-demo-password`。

默认使用演示套餐和模拟付款。接入自己的产品，请在[一人付官网](https://ai6666.com/opcpay/)创建项目、配置支付宝套餐并申请 API Key。

[接入教程](../../docs/quickstart.md) · [完整 API 文档](https://ai6666.com/opcpay/docs/)

## 查询真实订单支付状态

在真实服务端复用原购买用户和业务编号调用 `pay.transactionQuery({ user_id, idempotency_key })`，展示 `PAID/PENDING/REFUNDED/UNKNOWN` 与 `checked_at`。它读取后台最近验签结果，不强制实时查单；`purchaseQuery`、回跳和演示模式的模拟付款均不能作为真实付款证据。继续使用现有 `access`/`consume` 权益与交付校验。完整示例见[订单支付状态文档](../../docs/transaction-status.md)。演示页面不伪造支付宝核验结果。
