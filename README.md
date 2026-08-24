# ShopLite Observability Lab

Mini e-commerce laboratory app based on the PRD. Gunakan seperti user biasa: pilih produk, buat cart, checkout, dan bayar. Di belakangnya, setiap aksi memanggil REST API dengan traces, metrics, structured logs, dan endpoint slow/error untuk eksperimen SigNoz.

Panduan deploy dua VM lengkap dengan penjelasan setiap command tersedia di [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## Run

1. Install Node.js 20+.
2. Run `npm install`.
3. Copy `.env.example` to `.env` or export the variables in your shell.
4. Run `npm start` and open `http://localhost:3000`.

The app exports OTLP traces and metrics to `http://localhost:4318` by default. Untuk deployment dua VM, salin `.env.example` menjadi `.env` di VM2 dan ubah `localhost` menjadi IP VM1, misalnya `OTEL_EXPORTER_OTLP_ENDPOINT=http://10.0.0.10:4318`. Pastikan firewall VM1 mengizinkan TCP `4318` dari VM2. Logs aplikasi keluar sebagai JSON ke stdout.

## Useful checks

## Cara belajar dengan UI

1. Buka alamat VM2 pada port `3000`.
2. Klik `Tambah` pada produk. Ini memanggil `POST /api/cart`.
3. Klik `Lanjut ke checkout`, isi form, lalu klik `Bayar pesanan`. Ini memanggil `POST /api/orders` dan `POST /api/orders/:id/payment`.
4. Di SigNoz VM1, cari service `shoplite-api`, buka Traces, lalu cari trace terbaru. Atribut `order.id`, `order.total`, dan `payment.method` menjelaskan transaksi tersebut.
5. Klik tombol pada bagian `Tes sinyal`: normal menghasilkan 200, slow menghasilkan trace berdurasi panjang, dan HTTP 500 menghasilkan error.

## Peta data dua VM

Browser memanggil API Express di VM2. OpenTelemetry otomatis membuat trace HTTP, sementara kode bisnis membuat span order dan metric order/payment. SDK mengirim trace dan metric melalui OTLP HTTP ke OTel Collector/SigNoz di VM1 pada port `4318`; log JSON tetap ditulis ke stdout dan dapat dikoleksi oleh agent/log pipeline VM2.

Urutan deployment sederhana:

1. VM1: jalankan SigNoz Docker dan pastikan collector menerima OTLP HTTP pada `0.0.0.0:4318`. Catat IP VM1.
2. VM1: buka firewall TCP `4318` hanya dari IP VM2. Jangan gunakan `localhost` untuk koneksi dari VM2.
3. VM2: salin proyek, jalankan `npm install`, lalu salin `.env.example` menjadi `.env`.
4. VM2: isi `OTEL_EXPORTER_OTLP_ENDPOINT=http://IP_VM1:4318`, lalu jalankan `npm start`.
5. Dari browser, buka `http://IP_VM2:3000`. Buat satu order sampai pembayaran selesai.
6. Di SigNoz VM1, pilih service `shoplite-api` pada Traces. Buka trace terbaru dan cocokkan `order.id` dari layar aplikasi.

Troubleshooting paling mudah: cek `http://IP_VM2:3000/api/health`, lalu dari VM2 cek `Test-NetConnection IP_VM1 -Port 4318` atau `curl http://IP_VM1:4318`; setelah itu lihat service `shoplite-api` di SigNoz.

The order flow is available through `POST /api/orders`, `GET /api/orders/:id`, and `POST /api/orders/:id/payment`. Order spans include `order.id` and `order.total`; payment metrics include `payment.method`.

## Deploy ke VM2

GitHub bukan keharusan, tetapi paling praktis untuk belajar dan update aplikasi. Di komputer lokal:

```bash
git init
git add .
git commit -m "initial ShopLite lab"
git branch -M main
git remote add origin https://github.com/USERNAME/shoplite.git
git push -u origin main
```

Di VM2:

```bash
sudo apt update && sudo apt install -y git nodejs npm
git clone https://github.com/USERNAME/shoplite.git /opt/shoplite
cd /opt/shoplite
npm install --omit=dev
cp .env.example .env
nano .env
```

Isi `.env` dengan IP VM1, lalu jalankan sebagai service agar tetap hidup setelah SSH ditutup:

```bash
sudo tee /etc/systemd/system/shoplite.service > /dev/null <<'EOF'
[Unit]
Description=ShopLite Observability Lab
After=network.target

[Service]
WorkingDirectory=/opt/shoplite
ExecStart=/usr/bin/node /opt/shoplite/src/server.js
Restart=always
EnvironmentFile=/opt/shoplite/.env
User=ubuntu

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now shoplite
sudo systemctl status shoplite
```

Nginx belum diperlukan untuk tahap belajar. Akses langsung `http://IP_VM2:3000`; tambahkan Nginx nanti jika ingin port 80/HTTPS. Buka firewall VM2 hanya untuk port `3000` dari jaringanmu, dan buka port `4318` di VM1 hanya dari IP VM2.

## Load test API

Dari VM2, jalankan 100 request error dengan concurrency 10:

```bash
npm run load-test -- http://localhost:3000/api/test/error 100 10
```

Untuk request normal atau lambat:

```bash
npm run load-test -- http://localhost:3000/api/health 500 25
npm run load-test -- 'http://localhost:3000/api/test/slow?ms=1000' 50 5
```

Lihat **Traces** untuk latency, **Errors** untuk HTTP 500, dan request rate pada service `shoplite-api` di SigNoz.

## Stress CPU, RAM, dan disk VM2

Pasang alatnya sekali di VM2:

```bash
sudo apt update && sudo apt install -y stress-ng
chmod +x scripts/stress-vm2.sh
```

Jalankan selama 60 detik:

```bash
sudo ./scripts/stress-vm2.sh 60
```

Script memakai CPU, RAM sekitar 70%, dan file sementara 1 GB di `/tmp`, lalu menghapus file tersebut. Jalankan hanya saat eksperimen; hentikan dengan `Ctrl+C` bila VM terlalu berat.

## Alert disk 30% di SigNoz

Install SigNoz infrastructure/hostmetrics agent pada VM2 sesuai menu **Infrastructure Monitoring** SigNoz, arahkan OTLP agent ke collector VM1, dan pastikan metrik host VM2 masuk. Di SigNoz buat alert dari metric `system.filesystem.utilization` dengan kondisi **greater than `0.30`** selama 5 menit, filter host VM2 dan mount point `/` bila tersedia. Untuk CPU dan RAM gunakan metric `system.cpu.utilization` dan `system.memory.utilization` dengan threshold `0.70` dan `0.80`. Threshold disk 30% berarti pemakaian disk 30%, bukan sisa disk 30%.