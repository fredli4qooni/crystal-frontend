# crystal-frontend

Aplikasi web operasional **CRYSTAL.AI** (Credit Risk Analysis & Scoring Technology) berbasis **React 19 + TypeScript + Vite + Tailwind CSS v4**, berbahasa Indonesia profesional dengan dukungan penuh **Light Mode** (bawaan) dan **Dark Mode** sesuai [DESIGN.md](./DESIGN.md).

## Halaman Aplikasi
1. **Login (`/login`):** Form autentikasi email dan kata sandi standar (tanpa tombol *quick login*).
2. **Ringkasan Eksekutif (`/`)**: Status kesehatan ML Engine gRPC, *Circuit Breaker*, pembagian trafik *Canary*, latensi `p50/p95/p99`, *cache hit rate* Redis, status *Fairness Gate*, status PSI terbaru, dan jejak audit PostgreSQL.
3. **Penilaian Kredit (`/scoring`)**: Form 23 fitur dataset UCI dengan 3 preset profil numerik, uji penyamaran PII (UU PDP), visualisasi ambang risiko, Top-5 kontribusi SHAP berbahasa Indonesia, pengajuan keberatan Pasal 10 UU PDP, serta tab *Batch Benchmark ONNX*.
4. **Antrean Keberatan (`/appeals`)**: Daftar keberatan manusia (*Human-in-the-Loop*), panel detail alasan pemohon + SHAP, dan putusan audit `APPROVED`/`REJECTED` khusus `reviewer`/`admin`.
5. **MLOps & Drift (`/mlops`)**: Grafik PSI per fitur (ambang `0.10` dan `0.25`), simulasi `normal`/`data_drift`/`concept_drift`, *retraining* asinkron dengan *polling*, kontrol trafik *Canary* (0% sampai 100%), promosi model dengan penjagaan *Fairness Gate*, *1-Click Rollback*, dan log audit (akses penuh khusus `admin`, baca saja untuk `reviewer`).
6. **Fairness & Model Card (`/fairness`)**: Analisis *Equal Opportunity* lintas subkelompok, deteksi korelasi variabel proksi, dan *Live Model Card* dari artefak evaluasi UCI.

## Kredensial Akun Pengujian (Seeded Default `crystal-gateway`)
Antarmuka sengaja tidak menyediakan tombol *quick login*. Gunakan akun berikut untuk pengujian lokal:

| Peran | Email | Kata Sandi Default Dev |
| :--- | :--- | :--- |
| Frontliner | `frontliner@crystal.ai` | `CrystalFront!2026` |
| Credit Reviewer | `reviewer@crystal.ai` | `CrystalReview!2026` |
| Admin MLOps | `admin@crystal.ai` | `CrystalAdmin!2026` |

## Menjalankan Secara Lokal

Pastikan `crystal-ml-engine` (port `50051`) dan `crystal-gateway` (port `8080`) sudah aktif.

```powershell
npm install
npm run dev
```

Secara bawaan, Vite mem-proxy `/api` menuju `http://localhost:8080`. Untuk mengarahkan ke URL API berbeda, salin `.env.example` menjadi `.env` dan isi `VITE_API_BASE_URL`.

## Pengujian & Build Produksi

```powershell
npm run typecheck
npm test
npm run build
```
