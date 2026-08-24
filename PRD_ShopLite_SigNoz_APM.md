# PRD — ShopLite
## Mini E-Commerce untuk Studi Kasus APM, OpenTelemetry & SigNoz

**Version:** 1.0  
**Status:** Draft  
**Platform:** Web Application + REST API  
**Backend:** Node.js + Express.js  
**Database:** PostgreSQL  
**Observability:** OpenTelemetry + SigNoz  
**Deployment:** 2 VM Self-Hosted

### 1. Product Overview
ShopLite adalah aplikasi mini e-commerce untuk melihat produk, cart, checkout, pembayaran simulasi, dan status order. Aplikasi dirancang sebagai laboratory application untuk pembelajaran APM, OpenTelemetry, dan SigNoz.

### 2. Product Goal
- Instrumentation OpenTelemetry
- Distributed tracing
- Metrics dan logs
- Custom attributes
- Load testing
- Simulasi latency dan HTTP 500
- Alerting
- Infrastructure monitoring
- Troubleshooting

### 3. User Journey
`Home → Product List → Product Detail → Add to Cart → Cart → Checkout → Payment → Order Confirmation → Order Detail`

### 4. MVP Features
- Product list/detail
- Shopping cart
- Checkout
- Payment simulation
- Order management
- REST API
- OpenTelemetry instrumentation

### 5. REST API
- `GET /api/products`
- `GET /api/products/:id`
- `POST /api/cart`
- `GET /api/cart/:id`
- `POST /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders/:id/payment`
- `GET /api/health`
- `GET /api/test/slow`
- `GET /api/test/error`
- `GET /api/test/random-error`

### 6. Infrastructure
**VM1:** SigNoz, ClickHouse, OTel Collector  
**VM2:** Node.js/Express, PostgreSQL, OpenTelemetry, OTel Collector, infrastructure monitoring

### 7. OpenTelemetry
Telemetry:
- Traces
- Metrics
- Logs
- Resource attributes
- Business attributes

Contoh attributes:
- `service.name`
- `service.version`
- `deployment.environment`
- `host.name`
- `order.id`
- `payment.method`
- `product.id`
- `order.total`

### 8. APM Testing
- Normal request
- Slow request
- HTTP 500
- Random error
- Load test dengan 10/50/100 users
- Analisis request rate, error rate, P50, P95, P99

### 9. Infrastructure Testing
- CPU > 70%
- Memory > 80%
- Disk > 70%
- Alert firing dan recovery

### 10. Troubleshooting
- Collector berhenti
- Salah OTLP endpoint
- Port OTLP tertutup
- Invalid Collector YAML
- Pemeriksaan service, journal, port, firewall, dan connectivity

### 11. Success Criteria
- Telemetry berhasil masuk SigNoz
- Trace, metrics, logs terlihat
- Custom attributes muncul
- Load test berhasil
- HTTP 500 dapat diamati
- Alert triggered
- CPU/RAM/Disk termonitor
- Minimal 3 troubleshooting scenario berhasil

### 12. Final Demo
Normal transaction → trace analysis → simulate latency → simulate HTTP 500 → load test → alert → infrastructure stress → collector failure → troubleshooting → recovery.

**Objective:** ShopLite menjadi objek eksperimen observability end-to-end: instrumentation → telemetry → OTel Collector → SigNoz → analysis → alerting → troubleshooting.
