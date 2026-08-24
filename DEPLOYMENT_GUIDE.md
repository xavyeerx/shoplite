# ShopLite: Panduan Deploy dan Belajar Observability

Dokumen ini menjelaskan cara menjalankan ShopLite di VM2 dan mengirim telemetry ke SigNoz di VM1.

## 1. Topologi yang Dipakai

| Komponen | Server | Fungsi |
|---|---|---|
| SigNoz, ClickHouse, OTel Collector | VM1 `103.93.133.178` | Menerima dan menampilkan telemetry |
| ShopLite, OpenTelemetry SDK, host metrics agent | VM2 `43.157.247.139` | Menjalankan aplikasi dan mengirim data |

Aliran data aplikasi:

```text
Browser
  -> ShopLite API di VM2:3000
  -> OpenTelemetry SDK di proses Node.js
  -> OTel Collector/SigNoz VM1:4318
  -> Traces dan metrics di dashboard SigNoz
```

Aliran data infrastruktur:

```text
Host Metrics Agent di VM2
  -> OTel Collector/SigNoz VM1:4317 atau 4318
  -> CPU, RAM, filesystem VM2 di SigNoz
```

> Gunakan IP privat jika kedua VM berada dalam jaringan privat. IP publik di bawah hanya contoh berdasarkan server yang diberikan.

## 2. Yang Perlu Dipahami Dulu

- **Trace** adalah rekaman satu request dari awal sampai selesai. Contoh: klik bayar sampai API membuat order.
- **Metric** adalah angka yang dikumpulkan berkala. Contoh: jumlah order, CPU, RAM, dan pemakaian disk.
- **Log** adalah pesan kejadian. ShopLite menulis log order dan payment sebagai JSON ke stdout.
- **OTLP** adalah protokol pengiriman telemetry dari aplikasi/agent ke collector.
- **Port 3000** adalah port aplikasi ShopLite.
- **Port 4318** adalah OTLP melalui HTTP. Port `4317` biasanya digunakan untuk OTLP gRPC.

GitHub hanya digunakan untuk menyimpan dan mengambil source code. GitHub tidak mengirim telemetry dan tidak harus dipakai jika ingin menyalin source dengan `scp`.

## 3. Persiapan VM1: SigNoz

Bagian ini diasumsikan SigNoz Docker sudah terpasang di VM1.

### 3.1 Cek container SigNoz

```bash
docker ps
```

Perintah ini menampilkan container yang sedang berjalan. Pastikan container SigNoz dan collector aktif.

```bash
sudo ss -ltnp | grep -E ':4317|:4318|:3301|:8080'
```

Perintah ini menampilkan port TCP yang sedang listen. Port `4318` harus terbuka untuk menerima telemetry dari VM2. Port `8080` biasanya digunakan UI SigNoz, tergantung konfigurasi instalasi.

### 3.2 Cek firewall VM1

```bash
sudo ufw status
```

Perintah ini menampilkan aturan firewall yang aktif.

```bash
sudo ufw allow from 43.157.247.139 to any port 4318 proto tcp
```

Perintah ini mengizinkan VM2 mengirim telemetry OTLP HTTP ke VM1. Pembatasan berdasarkan IP lebih aman daripada membuka port ke semua sumber.

Jika agent VM2 menggunakan OTLP gRPC:

```bash
sudo ufw allow from 43.157.247.139 to any port 4317 proto tcp
```

Perintah ini membuka port OTLP gRPC hanya untuk VM2.

> Jangan membuka port database ClickHouse ke internet. UI SigNoz juga sebaiknya dibatasi dengan firewall atau VPN.

## 4. Persiapan VM2: Install Runtime

Login ke VM2:

```bash
ssh ubuntu@43.157.247.139
```

Perintah ini membuka sesi SSH sebagai user `ubuntu` ke VM2.

```bash
sudo apt update
```

Perintah ini memperbarui daftar package Ubuntu. Ini tidak meng-upgrade semua software.

```bash
sudo apt install -y git nodejs npm curl
```

Perintah ini memasang Git untuk mengambil source, Node.js dan npm untuk menjalankan aplikasi, serta curl untuk testing HTTP.

Cek instalasi:

```bash
node --version
npm --version
git --version
```

Perintah ini memastikan runtime dan tools sudah tersedia. Node.js versi 20 atau lebih baru direkomendasikan.

## 5. Mengambil Source Code ke VM2

### Pilihan A: Clone dari GitHub

Di komputer lokal, upload project ke repository GitHub terlebih dahulu:

```bash
git init
git add .
git commit -m "initial ShopLite lab"
git branch -M main
git remote add origin https://github.com/USERNAME/shoplite.git
git push -u origin main
```

Maksud command:

- `git init`: membuat repository Git lokal.
- `git add .`: memasukkan file project ke daftar commit.
- `git commit`: menyimpan snapshot source code.
- `git branch -M main`: memberi nama branch utama `main`.
- `git remote add origin`: menghubungkan folder lokal ke GitHub.
- `git push`: mengirim source ke GitHub.

Jangan commit file `.env` karena berisi konfigurasi environment. File `.env.example` aman untuk disimpan.

Di VM2:

```bash
sudo mkdir -p /opt/shoplite
sudo chown ubuntu:ubuntu /opt/shoplite
git clone https://github.com/USERNAME/shoplite.git /opt/shoplite
cd /opt/shoplite
```

Maksud command:

- `mkdir -p`: membuat folder instalasi aplikasi.
- `chown`: memberi user `ubuntu` hak mengelola folder tersebut.
- `git clone`: mengambil source dari GitHub.
- `cd`: masuk ke folder project.

Untuk repository private, gunakan SSH deploy key atau GitHub token. Jangan menaruh token langsung di command yang tersimpan di history.

### Pilihan B: Tanpa GitHub

Dari komputer lokal, source dapat disalin langsung:

```bash
scp -r . ubuntu@43.157.247.139:/tmp/shoplite
```

Perintah ini menyalin folder project ke VM2 melalui SSH. Pilihan ini cocok untuk percobaan sekali, tetapi GitHub lebih mudah untuk update berulang.

## 6. Install dan Konfigurasi ShopLite

Di VM2:

```bash
cd /opt/shoplite
npm install --omit=dev
```

Perintah ini mengunduh dependency dari `package.json` dan melewati dependency development. ShopLite belum memakai database eksternal; cart dan order disimpan di memory proses.

```bash
cp .env.example .env
```

Perintah ini membuat file konfigurasi lokal dari template.

```bash
nano .env
```

Perintah ini membuka editor terminal untuk mengubah konfigurasi. Isi file tersebut seperti ini:

```env
PORT=3000
OTEL_SERVICE_NAME=shoplite-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://103.93.133.178:4318
OTEL_RESOURCE_ATTRIBUTES=deployment.environment=vm2,service.version=1.0.0
```

Makna konfigurasi:

- `PORT=3000`: aplikasi listen di port 3000.
- `OTEL_SERVICE_NAME`: nama service yang dicari di SigNoz.
- `OTEL_EXPORTER_OTLP_ENDPOINT`: alamat collector SigNoz VM1.
- `OTEL_RESOURCE_ATTRIBUTES`: label tambahan untuk membedakan environment dan versi.

Cek koneksi VM2 ke collector VM1:

```bash
curl -i http://103.93.133.178:4318
```

Perintah ini menguji apakah VM2 dapat mencapai port OTLP HTTP VM1. Respons `404`, `405`, atau respons HTTP lain dari collector tetap menunjukkan port tercapai; error `Connection refused` atau timeout berarti firewall, binding port, atau alamat perlu diperiksa.

## 7. Menjalankan Aplikasi sebagai Service

Tes singkat terlebih dahulu:

```bash
cd /opt/shoplite
npm start
```

Perintah ini menjalankan Node.js di foreground. Tekan `Ctrl+C` setelah memastikan tidak ada error. Untuk penggunaan VM, gunakan systemd agar aplikasi otomatis hidup kembali.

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
```

Perintah ini membuat unit service systemd. `WorkingDirectory` menentukan folder aplikasi, `ExecStart` menentukan proses Node.js, `Restart=always` menghidupkan ulang aplikasi jika crash, dan `EnvironmentFile` membaca `.env`.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now shoplite
```

- `daemon-reload`: memberi tahu systemd bahwa file service baru sudah dibuat.
- `enable --now`: mengaktifkan service saat boot dan langsung menjalankannya sekarang.

```bash
sudo systemctl status shoplite
sudo journalctl -u shoplite -f
```

Perintah pertama melihat status service. Perintah kedua mengikuti log aplikasi secara real time. Tekan `Ctrl+C` untuk berhenti mengikuti log tanpa menghentikan aplikasi.

## 8. Membuka Aplikasi dari Browser

Di firewall VM2, buka port aplikasi:

```bash
sudo ufw allow 3000/tcp
sudo ufw status
```

Command pertama membuka port 3000. Command kedua memeriksa aturan yang aktif. Untuk server produksi, batasi sumber port 3000 ke IP kamu atau gunakan Nginx.

Buka dari browser:

```text
http://43.157.247.139:3000
```

Tes API dari VM2:

```bash
curl http://localhost:3000/api/health
```

Perintah ini menguji aplikasi langsung dari server dan tidak bergantung pada firewall publik.

## 9. Urutan Testing dari UI ke SigNoz

### 9.1 Transaksi normal

1. Buka `http://43.157.247.139:3000`.
2. Klik `Tambah` pada satu produk.
3. Klik `Lanjut ke checkout`.
4. Pilih metode pembayaran.
5. Klik `Bayar pesanan`.
6. Buka SigNoz VM1 dan cari service `shoplite-api`.
7. Buka trace terbaru.

Request yang terjadi:

```text
GET /api/products
POST /api/cart
POST /api/orders
POST /api/orders/:id/payment
```

Trace HTTP dibuat otomatis oleh OpenTelemetry. Span bisnis `shoplite.create_order` menambahkan atribut `order.id` dan `order.total`. Metric order dan payment juga bertambah.

### 9.2 Membuat latency

Klik `Slow request` pada UI, atau dari VM2:

```bash
curl "http://localhost:3000/api/test/slow?ms=3500"
```

Perintah ini menahan response sekitar 3,5 detik. Di SigNoz, lihat trace dengan durasi panjang dan bandingkan latency normal dengan slow request.

### 9.3 Membuat HTTP 500

Klik `HTTP 500` pada UI, atau jalankan load test kecil:

```bash
cd /opt/shoplite
npm run load-test -- http://localhost:3000/api/test/error 100 10
```

Makna argumen:

- URL endpoint: endpoint yang diuji.
- `100`: total request.
- `10`: jumlah request bersamaan.

Command ini sengaja menghasilkan 100 HTTP 500 dengan concurrency 10. Di SigNoz, lihat error rate dan trace yang gagal. Mulai dari jumlah kecil agar VM tidak terbebani.

Untuk endpoint normal:

```bash
npm run load-test -- http://localhost:3000/api/health 500 25
```

Perintah ini menghasilkan 500 request normal dengan concurrency 25. Gunakan untuk melihat request rate tanpa membuat error.

## 10. Infrastructure Monitoring VM2

Telemetry aplikasi tidak otomatis mengukur CPU, RAM, dan disk host. Untuk itu, pasang **SigNoz Infrastructure Monitoring / Host Metrics Agent** di VM2 melalui instruksi installer yang tersedia pada versi SigNoz kamu.

Saat konfigurasi agent, arahkan exporter ke VM1:

```text
OTLP HTTP: http://103.93.133.178:4318
OTLP gRPC: http://103.93.133.178:4317
```

Gunakan hanya salah satu endpoint sesuai konfigurasi agent. Pastikan port yang dipakai sudah dibuka pada firewall VM1.

Metric yang biasanya dipakai:

- `system.cpu.utilization`: pemakaian CPU dalam rentang 0 sampai 1.
- `system.memory.utilization`: pemakaian RAM dalam rentang 0 sampai 1.
- `system.filesystem.utilization`: pemakaian filesystem dalam rentang 0 sampai 1.

Contoh interpretasi:

- `0.70` = 70%.
- `0.80` = 80%.
- `0.30` = 30%.

## 11. Membuat Alert CPU, RAM, dan Disk

Buat tiga alert terpisah di SigNoz. Untuk setiap alert:

1. Buka menu **Alerts**.
2. Pilih **New Alert** atau buat alert dari metric chart.
3. Pilih metric sesuai tabel berikut.
4. Filter host VM2. Untuk disk, filter mount point `/` jika tersedia.
5. Atur kondisi dan durasi sesuai tabel.
6. Atur notification channel, misalnya email atau webhook.
7. Simpan alert.

| Alert | Metric | Kondisi |
|---|---|---|
| CPU tinggi | `system.cpu.utilization` | greater than `0.70` selama 5 menit |
| RAM tinggi | `system.memory.utilization` | greater than `0.80` selama 5 menit |
| Disk tinggi | `system.filesystem.utilization` | greater than `0.30` selama 5 menit |

Threshold `0.30` berarti disk terpakai lebih dari 30%, bukan sisa disk 30%. Pastikan metric sudah terlihat di chart sebelum membuat alert. Nama metric dapat sedikit berbeda sesuai versi SigNoz dan konfigurasi agent.

## 12. Stress Test VM2 untuk Memicu Alert

Pasang tool di VM2:

```bash
sudo apt update
sudo apt install -y stress-ng
```

Command pertama memperbarui daftar package. Command kedua memasang generator beban CPU dan RAM.

Jalankan script dari project:

Jalankan satu eksperimen pada satu waktu agar mudah dipahami:

```bash
cd /opt/shoplite
chmod +x scripts/stress-vm2.sh
sudo ./scripts/stress-vm2.sh cpu 60
```

- `chmod +x`: membuat script dapat dieksekusi.
- `cpu`: hanya menaikkan CPU.
- `ram`: hanya menaikkan RAM sekitar 70%.
- `disk`: membuat file sementara 1 GB dan membiarkannya sampai dihentikan.
- `all`: menguji CPU, RAM, dan disk bersamaan selama durasi yang dipilih.
- `60`: durasi CPU/RAM/all sekitar 60 detik.

Eksperimen CPU:

```bash
sudo ./scripts/stress-vm2.sh cpu 60
```

Eksperimen RAM:

```bash
sudo ./scripts/stress-vm2.sh ram 60
```

Eksperimen disk:

```bash
sudo ./scripts/stress-vm2.sh disk 60
```

Mode disk akan terus berjalan setelah file dibuat. Tekan `Ctrl+C` setelah alert disk aktif. Script menghapus file sementara saat berhenti.

Eksperimen semua resource:

```bash
sudo ./scripts/stress-vm2.sh all 60
```

Untuk setiap eksperimen, tunggu sampai durasi alert terpenuhi, lihat status **Firing** di SigNoz, lalu biarkan stress selesai atau tekan `Ctrl+C`. Setelah metric turun dan melewati durasi evaluasi, status alert harus kembali **Resolved/Recovered**.

Pantau kondisi VM dari terminal lain:

```bash
top
free -h
df -h
```

- `top`: melihat proses dan CPU secara live.
- `free -h`: melihat penggunaan RAM.
- `df -h`: melihat penggunaan filesystem.

Mulai dari 30 atau 60 detik. Jangan langsung memakai durasi panjang pada VM kecil. File disk 1 GB belum tentu melewati alert 30% jika kapasitas disk VM besar; cek `df -h` dahulu dan mulai dari CPU, lalu RAM, kemudian disk.

## 13. Update Aplikasi Setelah Push Baru

Di komputer lokal:

```bash
git add .
git commit -m "update ShopLite"
git push
```

Command tersebut menyimpan dan mengirim perubahan terbaru ke GitHub.

Di VM2:

```bash
cd /opt/shoplite
git pull
npm install --omit=dev
sudo systemctl restart shoplite
sudo journalctl -u shoplite -n 50 --no-pager
```

- `git pull`: mengambil source terbaru.
- `npm install`: memastikan dependency sesuai source.
- `systemctl restart`: menjalankan ulang aplikasi dengan source baru.
- `journalctl`: menampilkan 50 log terakhir tanpa mode follow.

## 14. Troubleshooting Berurutan

### UI tidak bisa dibuka

```bash
sudo systemctl status shoplite
curl http://localhost:3000/api/health
sudo ss -ltnp | grep ':3000'
```

Cek apakah service hidup, API merespons dari dalam VM2, dan port 3000 sedang listen.

### Telemetry tidak muncul di SigNoz

```bash
curl -i http://103.93.133.178:4318
sudo journalctl -u shoplite -n 100 --no-pager
```

Cek koneksi ke collector dan log aplikasi. Pastikan `.env` memakai IP VM1, bukan `localhost`.

### Port VM1 tidak bisa dicapai

Dari VM2:

```bash
nc -vz 103.93.133.178 4318
```

Perintah ini menguji koneksi TCP ke port collector. Jika `nc` belum tersedia:

```bash
sudo apt install -y netcat-openbsd
```

Jika gagal, periksa firewall cloud provider, firewall Ubuntu, binding Docker, dan port yang diekspos container SigNoz.

### Host metric tidak muncul

Pastikan agent infrastructure terpasang di VM2, service agent hidup, endpoint exporter benar, dan port agent sudah diizinkan pada VM1. Cari metric di chart sebelum membuat alert.

## 15. Nginx: Kapan Dibutuhkan?

Nginx tidak wajib untuk lab ini. Jalankan aplikasi langsung di port 3000 terlebih dahulu agar aliran datanya mudah dipahami.

Gunakan Nginx nanti jika membutuhkan:

- akses lewat port 80 atau 443;
- HTTPS;
- domain name;
- reverse proxy;
- beberapa aplikasi pada satu VM.

Nginx hanya meneruskan request ke ShopLite. OpenTelemetry tetap berjalan di proses Node.js VM2 dan tetap mengirim telemetry ke VM1.

## 16. Checklist Selesai

- [ ] SigNoz VM1 aktif.
- [ ] Port OTLP VM1 terbuka dari VM2.
- [ ] ShopLite VM2 merespons `/api/health`.
- [ ] Browser dapat membuka port 3000 VM2.
- [ ] Service `shoplite-api` terlihat di SigNoz.
- [ ] Trace transaksi order terlihat.
- [ ] Slow request terlihat sebagai latency tinggi.
- [ ] HTTP 500 terlihat sebagai error.
- [ ] Host metrics VM2 terlihat.
- [ ] Alert disk 30% berhasil dibuat.
- [ ] Stress test CPU/RAM berhasil memengaruhi chart.
