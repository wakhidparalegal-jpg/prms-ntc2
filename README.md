# PRODUCTION REPORT MONITORING SYSTEM (PRMS)

Aplikasi **Enterprise Manufacturing Execution System (MES)** untuk mengelola, mengunggah, mengarsipkan foto ke Google Drive, dan memonitor kepatuhan laporan aktivitas produksi harian berdasarkan masing-masing Group Leader (GL).

---

## Cara Deploy & Menjalankan (100% Google Apps Script Web App)

Seluruh antarmuka web, database Google Sheets, dan penyimpanan foto Google Drive berjalan langsung dari link Web App Google Apps Script (`.../exec`) tanpa perlu server tambahan.

### 1. Daftar File di Google Apps Script Editor
Buka **Google Spreadsheet** Anda -> **Extensions -> Apps Script**, lalu pastikan ke-5 file berikut tersedia di panel kiri **Files**:

1. **`setup.gs`** — Salin seluruh isi [gas/setup.gs](gas/setup.gs)
2. **`code.gs`** — Salin seluruh isi [gas/code.gs](gas/code.gs) *(gantikan seluruh isi `Code.gs` lama)*
3. **`index.html`** — Klik tombol **+** di samping *Files* -> pilih **HTML** -> beri nama `index` -> salin seluruh isi [gas/index.html](gas/index.html)
4. **`styles.html`** — Klik **+** -> **HTML** -> beri nama `styles` -> salin seluruh isi [gas/styles.html](gas/styles.html)
5. **`app.html`** — Klik **+** -> **HTML** -> beri nama `app` -> salin seluruh isi [gas/app.html](gas/app.html)

> **Penting:** Penamaan file HTML di Apps Script Editor wajib tepat `index`, `styles`, dan `app` (tanpa `.html` dobel saat mengetik nama file, Apps Script otomatis menambahkan `.html`).

### 2. Inisialisasi Database (Jika Belum Pernah)
1. Pilih fungsi **`setupPRMS`** pada toolbar atas di `setup.gs`, lalu klik **Run**.
2. Jika sebelumnya Anda sudah menjalankan `setupPRMS()`, aman dilewati (atau dijalankan ulang pun tidak menghapus data lama).

### 3. Deploy Versi Terbaru Web App
Karena Anda memperbarui `code.gs` dan menambah file HTML:
1. Klik **Deploy -> Manage deployments**.
2. Klik ikon **Pensil (Edit)** pada deployment aktif Anda.
3. Pada dropdown **Version**, pilih **New version**.
4. Pastikan **Execute as: Me** dan **Who has access: Anyone** (atau *Anyone with Google account* sesuai kebijakan pabrik).
5. Klik **Deploy** -> buka kembali URL Web App (`.../exec`). Sekarang halaman Login & Dashboard PRMS akan langsung tampil!

---

## Akun Login Awal

| Role | Email | Password Awal | Keterangan |
|---|---|---|---|
| `ADMIN` | `admin@prms.id` | `Admin@123` | Akses penuh 8 menu |
| `MANAGEMENT` | `manager@prms.id` | `Manager@123` | View & download laporan/analitik |
| `GROUP LEADER` | `achmad@prms.id` | `Gl@12345` | Upload & lihat laporan sendiri (`GL-001`) |
| `GROUP LEADER` | `budi@prms.id` | `Gl@12345` | Upload & lihat laporan sendiri (`GL-002`) |
| `GROUP LEADER` | `chairul@prms.id` | `Gl@12345` | Upload & lihat laporan sendiri (`GL-003`) |

> Segera ubah password awal melalui menu **User Management -> Reset Pass** setelah login pertama kali.
