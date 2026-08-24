require('./instrumentation');

const express = require('express');
const { trace, metrics } = require('@opentelemetry/api');

const app = express();
const port = Number(process.env.PORT || 3000);
const tracer = trace.getTracer('shoplite-business');
const meter = metrics.getMeter('shoplite-business');
const ordersCreated = meter.createCounter('shoplite.orders.created', { description: 'Orders created' });
const paymentsProcessed = meter.createCounter('shoplite.payments.processed', { description: 'Payments processed' });
const products = [
  { id: 'p-101', name: 'Canvas Tote', category: 'Everyday carry', price: 24, color: '#d8f3dc' },
  { id: 'p-102', name: 'Desk Lamp', category: 'Workspace', price: 68, color: '#ffe5b4' },
  { id: 'p-103', name: 'Stoneware Mug', category: 'Kitchen', price: 18, color: '#f7cad0' },
  { id: 'p-104', name: 'Field Notebook', category: 'Stationery', price: 12, color: '#cde7f0' }
];
const carts = new Map();
const orders = new Map();

app.use(express.json());
app.use(express.static('public'));

function log(event, data = {}) {
  console.log(JSON.stringify({ timestamp: new Date().toISOString(), event, ...data }));
}

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'shoplite-api', telemetry: 'enabled' }));
app.get('/api/products', (req, res) => res.json(products));
app.get('/api/products/:id', (req, res) => {
  const product = products.find((item) => item.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});
app.post('/api/cart', (req, res) => {
  const cartId = req.body.cartId || `cart-${Date.now()}`;
  const items = (req.body.items || []).map((item) => ({ productId: item.productId, quantity: Math.max(1, Number(item.quantity || 1)) }));
  carts.set(cartId, { id: cartId, items });
  res.status(201).json(carts.get(cartId));
});
app.get('/api/cart/:id', (req, res) => res.json(carts.get(req.params.id) || { id: req.params.id, items: [] }));
app.post('/api/orders', (req, res) => tracer.startActiveSpan('shoplite.create_order', (span) => {
  const items = req.body.items || [];
  const total = items.reduce((sum, item) => sum + (products.find((product) => product.id === item.productId)?.price || 0) * item.quantity, 0);
  const order = { id: `order-${Date.now()}`, items, total, status: 'pending_payment', createdAt: new Date().toISOString() };
  span.setAttribute('order.id', order.id); span.setAttribute('order.total', order.total);
  orders.set(order.id, order); ordersCreated.add(1, { 'order.status': order.status }); log('order.created', { orderId: order.id, total });
  span.end(); res.status(201).json(order);
}));
app.get('/api/orders/:id', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});
app.post('/api/orders/:id/payment', (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const method = req.body.method || 'card';
  order.status = 'paid'; order.payment = { method, paidAt: new Date().toISOString() };
  paymentsProcessed.add(1, { 'payment.method': method, 'payment.status': 'success' }); log('payment.processed', { orderId: order.id, method });
  res.json(order);
});
app.get('/api/test/slow', async (req, res) => {
  const delay = Math.min(10000, Math.max(100, Number(req.query.ms || 2500)));
  await new Promise((resolve) => setTimeout(resolve, delay));
  res.json({ status: 'slow-complete', delayMs: delay });
});
app.get('/api/test/error', (req, res) => res.status(500).json({ error: 'Intentional test error', hint: 'Inspect this request in SigNoz' }));
app.get('/api/test/random-error', (req, res) => Math.random() < 0.5 ? res.status(500).json({ error: 'Random failure' }) : res.json({ status: 'lucky' }));

app.listen(port, () => log('server.started', { port, otlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318' }));