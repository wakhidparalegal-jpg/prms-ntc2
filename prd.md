# PRODUCT REQUIREMENTS DOCUMENT (PRD)
# PRODUCTION REPORT MONITORING SYSTEM (PRMS)

================================================================================
ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)
================================================================================

## 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** PRODUCTION REPORT MONITORING SYSTEM (PRMS)
- **Masalah yang Diselesaikan:**
  Pada operasional manufaktur harian, pelaporan aktivitas produksi berbasis foto dari masing-masing Group Leader (GL) sering tersebar di chat/grup pesan, sulit dilacak siapa yang sudah/belum mengirim laporan sesuai batas waktu shift, rawan duplikasi atau foto tidak terstruktur, serta sulit dihitung tingkat kepatuhannya (*compliance*) secara objektif berdasarkan hari kerja wajib dan jadwal shift.
- **Solusi:**
  Membangun sistem web berstandar **Enterprise Manufacturing Execution System (MES)** untuk mengunggah, mengarsipkan foto secara terstruktur otomatis di Google Drive, memonitor kepatuhan upload harian secara *real-time* (auto-sync), menghitung analitik kepatuhan berbasis hari kerja & kalender libur, serta menyediakan kontrol akses berbasis peran (*Role-Based Access Control*).

---

## 2. Peran Pengguna (User Roles & Hak Akses)
1. **ADMIN**
   - Akses penuh ke seluruh 8 menu.
   - Mengelola master data Group Leader, Department, Production Area, Shift, Jadwal Wajib Upload, Hari Libur, dan Batas Waktu (Deadline) per shift.
   - Mengelola akun pengguna (`User Management`), membuat/menonaktifkan akun, dan mengatur role.
   - Melihat, mengunduh, memfilter, dan mengekspor seluruh laporan (Excel & PDF) serta melihat `AuditLogs`.
2. **MANAGEMENT**
   - Mengakses Dashboard, Report Monitoring, Report History, Compliance Analytics, dan ringkasan harian.
   - Melihat dan mengunduh foto laporan serta mengekspor laporan (Excel & PDF).
   - **Dibatasi:** Tidak dapat menghapus data laporan, tidak dapat mengubah master GL/User/Settings.
3. **GROUP LEADER (GL)**
   - Login menggunakan akun masing-masing yang terhubung ke data `GL_ID`.
   - Mengunggah foto laporan produksi milik sendiri pada halaman **Upload Production Report** (termasuk menambah foto susulan pada tanggal laporan yang sama).
   - Melihat status kepatuhan pribadi, notifikasi pengingat pribadi, dan riwayat laporan miliknya sendiri.
   - **Isolasi Ketat:** Tidak dapat melihat, mengubah, atau mengunduh laporan milik GL lain, serta tidak dapat mengakses menu manajemen admin.

---

## 3. Arsitektur & Lingkungan Kerja
- **Arsitektur Pilihan:** **Hybrid Enterprise Web App (Monorepo Terstruktur)**
  1. **Frontend & Server Proxy (Vercel — Next.js App Router + TypeScript):**
     - Framework: Next.js (App Router) + React + TypeScript.
     - Styling & UI: Tailwind CSS + komponen bergaya Shadcn UI + Lucide React Icons + font **Inter** / **Poppins**.
     - Charts: **Recharts** (interaktif & responsif).
     - Export: Library Excel (`.xlsx`) dan PDF (`.pdf`) di frontend berdasarkan data terverifikasi dari backend.
     - Server API Proxy (`/api/gas`): Meneruskan request frontend ke Google Apps Script Web App menggunakan environment variable (`GAS_WEBAPP_URL` dan `GAS_API_SECRET`) sehingga bebas hambatan CORS, bebas batasan iframe sandbox Google, dan kredensial backend terlindungi.
     - Klien In-Memory Caching + Optimistic UI & Invalidasi otomatis saat mutasi agar perpindahan menu instan (0 detik) namun tetap menyediakan tombol manual **Refresh Data** serta polling sinkronisasi otomatis untuk Dashboard.
  2. **Backend, Database & Cloud Storage (Google Apps Script + Google Sheets + Google Drive):**
     - `setup.gs`: Inisialisasi & *Safe Migration* 11 tab Google Sheets (idempoten, non-destruktif, tanpa karakter `_` pada nama tab, serta conditional initial seed untuk 3 Shift, 1 akun Admin awal, dan pengaturan default saat sheet pertama kali dibuat).
     - `code.gs`: Controller `doGet` / `doPost`, otentikasi hash SHA-256 + salt & session token, validasi RBAC per role, `LockService` anti-tabrakan penomoran ID, `SpreadsheetApp.flush()` setiap penulisan, `getDisplayValues()` untuk pembacaan bebas distorsi timezone (`Asia/Jakarta`), search/filter/pagination murni di backend, kalkulasi status & compliance otomatis, serta integrasi upload foto ke **Google Drive**.
     - **Google Drive Storage Structure:**
       ```text
       PRODUCTION_REPORTS/
       ├── GL_001_ACHMAD/
       │   ├── 2026/
       │   │   ├── 11_NOVEMBER/
       │   │   │   ├── 30_NOVEMBER/
       │   │   │   │   ├── IMG_001.jpg
       │   │   │   │   └── IMG_002.jpg
       │   │   └── 12_DECEMBER/
       ├── GL_002_BUDI/
       │   └── 2026/
       │       └── 11_NOVEMBER/
       ```
       - Foto disimpan sebagai file asli di Google Drive (bukan Base64 di database).
       - Database (`ReportImages`) hanya menyimpan `FileId`, `StoragePath`, `FileName`, `FileSize`, dan endpoint akses aman terotorisasi (`/api/image?fileId=...` atau URL Drive terkontrol sesuai role).

---

## 4. Alur Kerja Aplikasi (User Flow)
1. **Login & Otentikasi:**
   - User membuka aplikasi -> masuk ke halaman Login -> verifikasi email/username & password terhadap sheet `Users` (hash SHA-256 + salt) -> mendapatkan Session Token & profil role (`ADMIN` / `MANAGEMENT` / `GROUP LEADER`) + `glId` terkait -> diarahkan ke halaman sesuai role (Dashboard untuk Admin/Management, Dashboard Pribadi / Upload untuk GL).
2. **Setup Awal & Master Data (Admin):**
   - Admin mengelola `Departments`, `ProductionAreas`, `Shifts` (beserta jam mulai, jam selesai, dan batas deadline upload per shift), `GroupLeaders` (CRUD + jadwal hari wajib upload per GL), kalender hari libur di `Settings`, serta akun user di `UserManagement`.
3. **Upload Production Report (GL / Admin):**
   - Form otomatis mengisi **Tanggal Laporan** (default hari ini `Asia/Jakarta`), nama GL (otomatis terkunci jika login sebagai GL), Area/Department, Shift, dan **Kategori Laporan** (`Progress Produksi`, `Safety/5S`, `Quality/Problem`).
   - User drag-and-drop atau pilih beberapa foto (`JPG`, `JPEG`, `PNG`, `WEBP`, maks **5 MB/foto**, ukuran asli tanpa kompresi).
   - Preview grid muncul sebelum upload; user dapat menghapus atau mengganti foto sebelum klik Simpan.
   - **Pencegahan Duplikasi & Foto Susulan:** Backend mengecek apakah sudah ada laporan untuk `(gl_id, report_date, shift_id, category)`. Jika belum ada, backend membuat record `ProductionReports` baru dengan ID sekuensial (`RPT-YYYYMMDD-XXX`). Jika sudah ada, sistem memberi informasi bahwa laporan hari/shift tersebut sudah tercatat dan otomatis **melampirkan foto susulan** ke folder tanggal & record laporan yang sama (tanpa menduplikasi header laporan).
   - Upload foto dikirim dalam antrean berurutan ke `code.gs` dengan indikator progress bar per foto agar stabil terhadap limit Google Apps Script.
   - Waktu server dicatat otomatis (`UploadedAt`), status laporan langsung dievaluasi terhadap deadline shift menjadi **`DONE`** atau **`LATE`**, notifikasi & `AuditLogs` dicatat, dan cache Dashboard otomatis di-invalidate.
4. **Monitoring, Analitik & Arsip:**
   - **Dashboard:** Menampilkan 6 Summary Cards, 5 grafik Recharts dari data riil, dan tabel status GL (`HIJAU/DONE`, `MERAH/PENDING`, `KUNING/LATE atau SEBAGIAN`), dengan auto-refresh berkala.
   - **Report Monitoring:** Memilih tanggal di kalender atau filter Bulan/Tahun, Department, Shift, dan GL; melihat detail foto modal (`View Detail`); serta Export ke **Excel (.xlsx)** dan **PDF**.
   - **Compliance Analytics:** Menghitung kepatuhan per GL berdasarkan **hari kerja wajib** sesuai jadwal GL dikurangi hari libur di kalender, menampilkan peringkat, Highest/Lowest/Average, grafik batang/garis, dan indikator (`EXCELLENT`, `GOOD`, `WARNING`, `POOR`).
   - **Report History:** Pencarian & filter arsip di backend (pagination Limit & Offset), preview gambar, download foto, lihat detail, dan export.

---

## 5. Desain Basis Data (11 Tab Google Sheets — Tanpa Karakter `_`)
Seluruh tab menggunakan penamaan PascalCase tanpa underscore (`_`) dan pembacaan berbasis indeks kolom (`COL`).

| No | Nama Tab Sheet | Deskripsi & Relasi Utama | Kolom Baku (Urutan Indeks `0..N`) | Contoh Data |
|---|---|---|---|---|
| 1 | `Users` | Akun login & role | `UserId`, `Email`, `FullName`, `PasswordHash`, `Salt`, `Role`, `GlId`, `IsActive`, `CreatedAt`, `LastLoginAt` | `USR-001`, `admin@prms.id`, `Administrator`, `<hash>`, `<salt>`, `ADMIN`, ``, `TRUE`, `2026-11-30 08:00:00`, `` |
| 2 | `GroupLeaders` | Master Group Leader | `GlId`, `EmployeeId`, `GlCode`, `FullName`, `DepartmentId`, `AreaId`, `ShiftId`, `Email`, `RequiredDays`, `IsActive`, `CreatedAt` | `GL-001`, `EMP-1024`, `GL_001_ACHMAD`, `Achmad`, `DEPT-01`, `AREA-01`, `SHF-01`, `achmad@pabrik.id`, `MON,TUE,WED,THU,FRI,SAT`, `TRUE`, `2026-11-30 08:00:00` |
| 3 | `Departments` | Master Departemen | `DepartmentId`, `Code`, `Name`, `Description`, `IsActive` | `DEPT-01`, `PROD`, `Production`, `Departemen Produksi Utama`, `TRUE` |
| 4 | `ProductionAreas` | Master Area Produksi (FK: `DepartmentId`) | `AreaId`, `DepartmentId`, `Code`, `Name`, `IsActive` | `AREA-01`, `DEPT-01`, `WLD`, `Welding`, `TRUE` |
| 5 | `Shifts` | Master Shift & Batas Deadline | `ShiftId`, `ShiftCode`, `ShiftName`, `StartTime`, `EndTime`, `DeadlineTime`, `GraceMinutes`, `IsActive` | `SHF-01`, `1`, `Shift 1`, `07:00`, `15:00`, `16:00`, `0`, `TRUE` |
| 6 | `ReportSchedules` | Jadwal Wajib & Kalender Hari Libur | `ScheduleId`, `ScheduleType`, `TargetDate`, `GlId`, `ShiftId`, `IsWorkingDay`, `CustomDeadline`, `Notes` | `SCH-20261130-001`, `HOLIDAY`, `2026-12-25`, ``, ``, `FALSE`, ``, `Hari Raya Natal` |
| 7 | `ProductionReports` | Header Laporan Produksi (FK: `GlId`, `DepartmentId`, `AreaId`, `ShiftId`) | `ReportId`, `GlId`, `DepartmentId`, `AreaId`, `ShiftId`, `ReportDate`, `Category`, `Description`, `Status`, `PhotoCount`, `CreatedAt`, `UploadedAt`, `UpdatedBy` | `RPT-20261130-001`, `GL-001`, `DEPT-01`, `AREA-01`, `SHF-01`, `2026-11-30`, `Progress Produksi`, `Line welding berjalan normal`, `DONE`, `3`, `2026-11-30 14:20:00`, `2026-11-30 14:22:10`, `USR-002` |
| 8 | `ReportImages` | Metadata Foto Drive (FK: `ReportId`, `GlId`) | `ImageId`, `ReportId`, `GlId`, `DriveFileId`, `StoragePath`, `FileName`, `MimeType`, `FileSize`, `UploadedAt` | `IMG-20261130-001`, `RPT-20261130-001`, `GL-001`, `1AbC...`, `PRODUCTION_REPORTS/GL_001_ACHMAD/2026/11_NOVEMBER/30_NOVEMBER/IMG_001.jpg`, `IMG_001.jpg`, `image/jpeg`, `1420500`, `2026-11-30 14:22:10` |
| 9 | `ComplianceRecords` | Rekap Kepatuhan Bulanan/Periode per GL (FK: `GlId`) | `ComplianceId`, `GlId`, `PeriodMonth`, `RequiredDays`, `UploadedDays`, `LateDays`, `CompliancePct`, `Rating`, `CalculatedAt` | `CMP-202611-001`, `GL-001`, `2026-11`, `26`, `24`, `2`, `92.31`, `GOOD`, `2026-11-30 18:00:00` |
| 10 | `Notifications` | Notifikasi GL & Ringkasan Management | `NotificationId`, `TargetUserId`, `TargetGlId`, `TargetRole`, `Title`, `Message`, `Type`, `IsRead`, `RelatedDate`, `CreatedAt` | `NTF-20261130-001`, ``, `GL-001`, `GROUP LEADER`, `Pengingat Laporan Shift 1`, `Laporan tanggal 2026-11-30 belum diunggah.`, `WARNING`, `FALSE`, `2026-11-30`, `2026-11-30 16:05:00` |
| 11 | `AuditLogs` | Jejak Aktivitas Penting | `AuditId`, `UserId`, `UserEmail`, `UserRole`, `Action`, `TargetModule`, `TargetId`, `Details`, `CreatedAt` | `AUD-20261130-001`, `USR-001`, `admin@prms.id`, `ADMIN`, `CREATE_REPORT`, `ProductionReports`, `RPT-20261130-001`, `Upload 3 foto oleh Achmad`, `2026-11-30 14:22:10` |

---

## 6. Aturan Validasi & Logika Khusus
1. **Penomoran Kode Unik Otomatis (Anti-Tabrakan):**
   - Format standar: `RPT-YYYYMMDD-XXX`, `IMG-YYYYMMDD-XXX`, `GL-XXX`, `USR-XXX`, `AUD-YYYYMMDD-XXX`, `NTF-YYYYMMDD-XXX`, `SCH-YYYYMMDD-XXX`.
   - Dihitung di backend dengan memindai `MAX + 1` pada periode berjalan (bukan `rowCount + 1`) dan dilindungi `LockService.getScriptLock()`.
2. **Validasi File Upload:**
   - Tipe diizinkan: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`.
   - Ukuran maksimal: **5 MB per file** (ukuran asli tanpa kompresi, sesuai pilihan pengguna).
   - Validasi form wajib: Tanggal, GL, Department/Area, Shift, Kategori (`Progress Produksi`, `Safety/5S`, `Quality/Problem`), minimal 1 foto, dan Keterangan tidak boleh kosong.
3. **Aturan Status Otomatis (`DONE`, `LATE`, `PENDING`, `PARTIAL`):**
   - **HIJAU (`DONE`):** GL memiliki minimal 1 laporan terunggah pada tanggal & shift wajib sebelum/tepat pada `DeadlineTime` shift tersebut.
   - **KUNING (`LATE` / Upload Sebagian):** GL sudah upload tetapi melewati `DeadlineTime` shift, atau baru mengunggah sebagian jika ada catatan revisi/susulan yang ditandai belum lengkap.
   - **MERAH (`PENDING`):** GL belum mengunggah laporan sama sekali pada tanggal & shift wajib tersebut (termasuk saat melewati batas waktu, sistem memicu notifikasi pengingat otomatis).
4. **Formula Compliance (Berbasis Hari Kerja & Jadwal Wajib):**
   - Hari wajib dihitung dari tanggal mulai sampai akhir periode **hanya pada hari yang termasuk `RequiredDays` milik GL** (default misal Senin–Sabtu atau sesuai pengaturan per GL) **dikurangi** hari yang ditandai `HOLIDAY` (`IsWorkingDay = FALSE`) di `ReportSchedules`.
   - Rumus:
     $$\text{Compliance (\%)} = \left(\frac{\text{Jumlah Hari Wajib Dimana GL Upload}}{\text{Total Hari Wajib Upload pada Periode}}\right) \times 100\%$$
   - Indikator:
     - `95.00% – 100.00%` = **EXCELLENT**
     - `90.00% – 94.99%` = **GOOD**
     - `80.00% – 89.99%` = **WARNING**
     - `< 80.00%` = **POOR**
5. **Keamanan & Akses Gambar:**
   - Password di-hash dengan `SHA-256 + random salt` di backend; tidak pernah disimpan plain text.
   - Token sesi diverifikasi pada setiap pemanggilan API.
   - Group Leader hanya dapat membaca record dan membuka gambar yang `GlId`-nya cocok dengan `GlId` akun login miliknya.
   - Akses gambar Drive disajikan melalui proxy Next.js (`/api/image`) yang memvalidasi sesi & role pengguna sebelum mengalirkan file dari Google Drive/Apps Script.

---

## 7. Rencana Antarmuka & Desain (Anti-AI Enterprise MES)
- **Palet Warna:**
  - Background utama: Deep Industrial Charcoal / Dark Navy (`#0B1120`, `#111827`, `#1E293B`).
  - Aksen primer: Electric Blue (`#2563EB` / `#3B82F6`).
  - Aksen status sukses: Industrial Emerald Green (`#10B981`), Warning Amber (`#F59E0B`), Critical Red (`#EF4444`).
  - Tipografi utama: Putih bersih (`#F8FAFC`) dan Slate abu-abu terbaca (`#94A3B8`) dengan font **Inter** & **Poppins**.
- **Navigasi & Responsivitas:**
  - Desktop/Tablet: Sidebar kiri tetap (8 menu utama) + top header status sinkronisasi, notifikasi lonceng, dan profil user.
  - Smartphone (Mobile-Friendly): Bilah navigasi bawah berisi menu inti + tombol drawer/menu **"Lainnya"** di sebelah kanan untuk sisa menu.
- **Tata Letak:**
  - **Dashboard:** 6 Summary Cards dalam Grid responsif 3 kolom (desktop) / 2 kolom (mobile), 5 grafik Recharts (Daily Upload Compliance, Monthly Upload Compliance, Perbandingan Kepatuhan per GL, Tren Upload Harian, Donat Perbandingan GL Sudah vs Belum Upload), dan tabel Status Monitoring GL dengan badge warna & teks utuh anti-potong.
  - **Upload Production Report:** Dropzone drag & drop, antrean upload dengan progress bar per foto, preview thumbnail, ganti/hapus sebelum simpan, dan info otomatis jika laporan hari tersebut sudah ada (mode tambah foto susulan).
  - **Report Monitoring:** Pemilih tanggal/kalender interaktif + filter Department, Shift, GL + tabel monitoring + tombol View Detail (lightbox foto) + tombol Export Excel & PDF.
  - **Compliance Analytics:** Kartu Highest/Lowest/Average, grafik batang & garis tren harian/bulanan, serta tabel ranking dengan badge indikator.
  - **Group Leader Management, Report History, User Management, Settings:** Tabel dengan pencarian & pagination di backend, modal CRUD modern, pengaturan shift deadline & kalender libur, serta toast/modal kustom (tanpa `alert`/`confirm` bawaan browser).

---

## 8. Kriteria Pengujian (Checklist Verifikasi User)
- [ ] Menjalankan `setup.gs` di Google Apps Script berhasil membuat 11 tab sheet dan folder `PRODUCTION_REPORTS` di Google Drive tanpa error.
- [ ] Login sebagai `ADMIN`, `MANAGEMENT`, dan `GROUP LEADER` memunculkan menu dan hak akses yang berbeda sesuai role.
- [ ] Mengunggah 2+ foto (`JPG/PNG/WEBP`, maks 5 MB) oleh GL membuat folder `PRODUCTION_REPORTS/GL_XXX_NAMA/YYYY/MM_BULAN/DD_BULAN/IMG_XXX.ext` di Google Drive dan menyimpan metadata ke `ProductionReports` & `ReportImages`.
- [ ] Mengunggah ulang pada tanggal/shift/kategori yang sama tidak menduplikasi baris laporan melainkan menambahkan foto susulan.
- [ ] Dashboard otomatis memperbarui jumlah GL sudah/belum upload, jumlah foto, persentase compliance, dan 5 grafik dari data riil Google Sheets.
- [ ] Report Monitoring dapat memfilter per tanggal, area, shift, GL, membuka foto detail, dan mengekspor Excel (.xlsx) & PDF.
- [ ] Compliance Analytics menghitung persentase sesuai jumlah hari kerja wajib (mengabaikan hari libur di Settings).
- [ ] GL tidak dapat melihat atau mengakses laporan milik GL lain.

================================================================================
ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
================================================================================

## Status Arsitektur & Lingkungan Aktif
- **Target Deployment Aktif (Sinkron Dual-Frontend + Otomatisasi GitHub Actions):**
  - **Google Apps Script (`gas/`):** `gas/setup.gs`, `gas/code.gs`, `gas/index.html`, `gas/styles.html`, `gas/app.html`, `gas/appsscript.json`.
  - **Next.js App Router (`src/` — Vercel `prms-ntc2`):** Tersedia dan **sudah diselaraskan penuh dengan GAS v2.14+** (branding `PRMS WELDING PLANT 2`, logo PT Nusa Toyotetsu transparan dengan pemotongan teks otomatis, `Settings > Group Leader` + import/export Excel NIK/NAMA/SHIFT, Delete GL, Unduh ZIP, dan Sinkronkan Foto Drive).
  - **Pipeline Otomatisasi (`.github/workflows/gas-sync.yml` + `.clasp.json.example`):** Push ke `main` pada `wakhidparalegal-jpg/prms-ntc2` memicu build & deploy otomatis di Vercel, dan (setelah secret `CLASPRC_JSON`, `GAS_SCRIPT_ID`, serta opsional `GAS_DEPLOYMENT_ID` diisi di GitHub Actions) otomatis menjalankan `clasp push` & `clasp deploy` ke Google Apps Script (plus dukungan `workflow_dispatch` untuk `pull_from_gas`).
- **Database & Cloud Storage:** Google Sheets (11 tab tanpa underscore `_`) + Google Drive (`PRODUCTION_REPORTS/GL_XXX_NAMA/YYYY/MM_BULAN/DD_BULAN/IMG_XXX.ext`).
- **Komunikasi & Keamanan:** `google.script.run` (`apiLogin`, `apiVerifySession`, `apiLogout`, `apiCall`) dengan token sesi `CacheService`, hash `SHA-256 + Salt`, serta `doPost(e)` dengan `PRMS_API_SECRET`. Mode `PUBLIC_GL` (`PUBLIC-GL`) hanya diizinkan memanggil endpoint operasional/upload (`isPublicGlAllowedAction_`); seluruh endpoint manajemen, pengaturan (`Settings`), `Users`, `AuditLogs`, `Unduh ZIP`, dan `Hapus Laporan` wajib memiliki sesi `ADMIN`.
- **Arsitektur Zero-Loading & Caching:** `doGet()` menyuntikkan *Server-Side Bootstrap Data* (`window.__PRMS_BOOTSTRAP__`) yang di-cache via `CacheService.getScriptCache()` dengan versi otomatis (`PRMS_DATA_VER`, prefix `PRMS_V8_`) dan *per-execution memoization* (`REQ_SS_CACHE_`, `REQ_ROWS_CACHE_`). Frontend GAS memakai *Stale-While-Revalidate* (`STATE.cache` + `localStorage` `prms_swr_v8_`), *Warmup Bundle* (`getWarmupBundle`), *Optimistic UI* untuk semua aksi CRUD & hapus laporan, *CacheStorage* (`prms-img-v2`) untuk foto Drive, serta *Background Upload Queue* non-blocking (`#bg-upload-pill`).
- **Zona Waktu Baku:** `Asia/Jakarta` (`yyyy-MM-dd HH:mm:ss` / `yyyy-MM-dd`).

## Skema Kolom Database Terkini (0-Based Index Mapping)
- `Users`: `[0:UserId, 1:Email, 2:FullName, 3:PasswordHash, 4:Salt, 5:Role, 6:GlId, 7:IsActive, 8:CreatedAt, 9:LastLoginAt, 10:ResetPassword]`
- `GroupLeaders`: `[0:GlId, 1:EmployeeId, 2:GlCode, 3:FullName, 4:DepartmentId, 5:AreaId, 6:ShiftId, 7:Email, 8:RequiredDays, 9:IsActive, 10:CreatedAt, 11:TargetPhotos]`
- `Departments`: `[0:DepartmentId, 1:Code, 2:Name, 3:Description, 4:IsActive]`
- `ProductionAreas`: `[0:AreaId, 1:DepartmentId, 2:Code, 3:Name, 4:IsActive]`
- `Shifts`: `[0:ShiftId, 1:ShiftCode, 2:ShiftName, 3:StartTime, 4:EndTime, 5:DeadlineTime, 6:GraceMinutes, 7:IsActive]`
- `ReportSchedules`: `[0:ScheduleId, 1:ScheduleType, 2:TargetDate, 3:GlId, 4:ShiftId, 5:IsWorkingDay, 6:CustomDeadline, 7:Notes]`
- `ProductionReports`: `[0:ReportId, 1:GlId, 2:DepartmentId, 3:AreaId, 4:ShiftId, 5:ReportDate, 6:Category, 7:Description, 8:Status, 9:PhotoCount, 10:CreatedAt, 11:UploadedAt, 12:UpdatedBy]`
- `ReportImages`: `[0:ImageId, 1:ReportId, 2:GlId, 3:DriveFileId, 4:StoragePath, 5:FileName, 6:MimeType, 7:FileSize, 8:UploadedAt]`
- `ComplianceRecords`: `[0:ComplianceId, 1:GlId, 2:PeriodMonth, 3:RequiredDays, 4:UploadedDays, 5:LateDays, 6:CompliancePct, 7:Rating, 8:CalculatedAt]`
- `Notifications`: `[0:NotificationId, 1:TargetUserId, 2:TargetGlId, 3:TargetRole, 4:Title, 5:Message, 6:Type, 7:IsRead, 8:RelatedDate, 9:CreatedAt]`
- `AuditLogs`: `[0:AuditId, 1:UserId, 2:UserEmail, 3:UserRole, 4:Action, 5:TargetModule, 6:TargetId, 7:Details, 8:CreatedAt]`

## Logika Bisnis & Formula Hitung Terkini
- **Alur Masuk & Hak Akses Aplikasi (Mode GL Tanpa Login + Login Khusus Admin):**
  - Saat aplikasi dibuka (`.../exec`), pengguna langsung masuk ke dalam aplikasi dalam mode **Group Leader (`PUBLIC_GL`)** tanpa layar login dan langsung diarahkan ke menu **Upload Production Report**.
  - Pada mode `PUBLIC_GL`, menu yang tampil adalah **Dashboard**, **Upload Production Report** (dropdown Nama GL terbuka agar GL memilih namanya sendiri), **Report Monitoring**, **Report History**, dan **Compliance Analytics** (read-only tanpa tombol `Unduh ZIP` maupun `Hapus Laporan`).
  - Tombol **Login Admin** tersedia di dalam aplikasi (header atas, footer sidebar desktop, dan drawer mobile) dan membuka modal login yang **hanya mengizinkan akun ber-role `ADMIN`** (`apiLogin` menolak role non-Admin). Kotak panduan *"Lupa Akun atau Password?"* tidak ditampilkan pada UI login, sementara mekanisme pemulihan password admin di backend melalui kolom `ResetPassword` (kolom K, format plain text `@`) pada tab `Users` Data Base tetap aktif secara senyap (`SHA-256 + Salt` otomatis dan dibersihkan saat login pertama kali di `handleLogin_()`).
  - Menu **Settings** (beserta 4 sub-menunya: *Group Leader*, *Kalender Kerja & Libur*, *Department & Area*, *Audit Logs*), **Group Leader Management**, **User Management**, tombol **Unduh Hasil Upload (ZIP)**, dan tombol **Hapus Laporan** hanya muncul dan dapat dieksekusi setelah login sebagai `ADMIN`. Saat `Logout Admin`, aplikasi kembali ke mode `PUBLIC_GL`. Tab UI *Deadline & Shift* telah dihapus karena status `LATE` tidak dipakai lagi, sementara master `Shifts` (`SHF-01` Shift Blue & `SHF-02` Shift Red) tetap dijaga di Data Base untuk pengelompokan & badge GL.
- **Master Shift Aktif:** `SHF-01` (**Shift Blue**, kode `BLUE`) dan `SHF-02` (**Shift Red**, kode `RED`); tersedia fungsi migrasi non-destruktif `migrasiKeShiftBlueRed()` di `gas/setup.gs`. Tampilan UI menggunakan `shiftBadgeHtml()` yang membaca `shiftCode` dan `shiftName` agar **Shift Red** selalu berwarna merah (`.badge-shift-red`) dan **Shift Blue** berwarna biru (`.badge-shift-blue`) secara konsisten di semua modul (`Settings > Group Leader`, `Group Leader`, `Dashboard`, `Report Monitoring`, `Report History`, `Compliance Analytics`).
- **Format Baku NIK Group Leader:** Seluruh NIK numerik dinormalisasi menjadi **5 digit dengan angka `0` di depan** (contoh: `544` -> `00544`, `4536` -> `04536`) melalui `normalizeNik_()` (`gas/code.gs`) & `normalizeNikClient()` (`gas/app.html`). Penulisan ke Google Sheets mengunci kolom `EmployeeId` sebagai Plain Text (`@`) sebelum `setValues()`, pembacaan Excel menggunakan `raw: false`, ekspor Excel menandai sel angka string dengan format `@`, dan tersedia fungsi migrasi `migrasiFormatNik5Digit()` di `gas/setup.gs`.
- **Proteksi Penghapusan (Delete) Group Leader:** Penghapusan permanen GL (`crudGroupLeader` dengan `op: 'delete'`) dilindungi `LockService` dan hanya diizinkan jika GL belum memiliki riwayat laporan (`ProductionReports` / `ReportImages`) dan belum tertaut ke akun `Users`; jika masih ada relasi, sistem menolak hapus permanen dan mengarahkan admin memakai `Nonaktifkan`.
- **Upload Foto (Form Ringkas — Kamera HP, Kamera Live & Galeri):** Form upload menampilkan input **Tanggal Laporan** (default kosong `""` — pengguna wajib memilih/mengisi sendiri, dengan teks pengingat *"Pastikan pilih tanggal, bulan, tahun sesuai dengan Foto laporan produksi yang akan di UPLOAD"*, dan dikosongkan kembali setelah upload selesai), **Nama Group Leader** (dikelompokkan dalam `<optgroup>` **Shift Blue** dan **Shift Red**, dengan teks pengingat *"Pilih Group Leader sesuai dengan Foto Laporan Produksi yang akan di Upload"*), serta area upload dengan opsi: `<label>` ketukan langsung **Ambil Foto (Kamera HP)** (`<input type="file" accept="image/*" capture="environment">`, `opacity-0`), tombol **Kamera Live (Web)** (`getUserMedia` dalam modal dengan pesan fallback jika iframe memblokir), dan `<label>` **Pilih dari Galeri / File** (`accept="image/*" multiple` untuk memicu Photo Picker multi-pilih/tandai sekaligus di HP + *drag & drop*), header ringkasan antrean foto (`Antrean Foto (N foto siap upload)`, indikator proses, dan tombol **Hapus Semua**), plus banner deteksi *in-app browser* (WhatsApp/MedSos) di kedua frontend. Foto kamera/galeri dinormalisasi ke `JPG/PNG/WEBP` (maks `1 MB/foto`; foto `> 1 MB` atau format kamera/galeri non-standar otomatis dikonversi/dikompresi via Canvas hingga `<= 1 MB` sebelum upload, dengan batas keras `1 MB` di backend). `DepartmentId`, `AreaId`, dan `ShiftId` otomatis diambil backend dari master `GroupLeaders`; `Category` default `'Progress Produksi'`; `Description` default `'Foto Laporan Produksi'`. Pencegahan duplikasi & mode foto susulan mencocokkan `GlId + ReportDate`.
- **Sinkronisasi Foto Google Drive:** `handleGetDriveImage_` menolak file yang hilang atau berstatus `isTrashed()`, dan frontend membersihkan entri `CacheStorage` (`prms-img-v2`) bila foto gagal dimuat/terhapus di Drive. Tersedia aksi Admin **Sinkronkan Foto Drive** (`syncDeletedDriveImages` & fungsi GAS `sinkronkanFotoDriveTerhapus()`) untuk membersihkan baris `ReportImages` yatim dan menyelaraskan `ProductionReports`.
- **Status Evaluasi (2 Status Utama, Tanpa Kuning):** Hanya ada dua hasil status upload aktif: **Hijau (`DONE` — Sudah Upload)** untuk setiap laporan yang memiliki foto terunggah (`photoCount > 0`), dan **Silang Merah (`PENDING` — Belum Upload)** untuk hari kerja wajib tanpa foto (`photoCount === 0` atau belum ada laporan); status kuning (`LATE` / `PARTIAL`) dihilangkan dari seluruh antarmuka dan perhitungan, sementara data historis `LATE` di sheet otomatis dipetakan menjadi **Hijau (`DONE`)**. Hari libur / jadwal off tetap netral (`OFF` / `-`) dan tanggal masa depan tetap netral (`FUTURE` / `·`).
- **Target Foto per Group Leader (Mode Informatif — Opsi B) & Pemisahan Metrik Capaian vs Kepatuhan:** Setiap Group Leader memiliki atribut `TargetPhotos` (indeks kolom `11` di `GroupLeaders`, integer `>= 1`, default `1` untuk data lama melalui `ensureGlTargetPhotosColumn_()` & `normalizeTargetPhotos_()`). Pengaturan target tersedia di `Settings > Group Leader` (tabel, modal Tambah/Edit, serta kolom opsional `TARGET FOTO` pada Export/Import Excel) dan `Group Leader Management`. Pada **Upload Production Report**, form menampilkan progres target harian GL terpilih (`target`, `terunggah`, `antrean`, `kurang X foto`). Pada **Dashboard** dan **Compliance Analytics**, dua metrik utama ditampilkan berdampingan tanpa saling menimpa rumus: **Kepatuhan (`%`)** = `(UploadedWorkingDays / TotalRequiredWorkingDays) * 100` (berbasis `photoCount > 0`, status Hijau `DONE` vs Silang Merah `PENDING`), sedangkan **Capaian Foto (`%`)** = `(Foto Terunggah / Target Foto GL pada Periode) * 100` (tersedia per Shift `Shift Blue` vs `Shift Red`, per GL pada grafik perbandingan, pada kolom `Capaian` Matriks Bulanan + Excel, pada tabel Status Monitoring GL harian/bulanan, serta di ranking & export Compliance Analytics).
- **Compliance & Matriks Bulanan Dashboard:** `(UploadedWorkingDays / TotalRequiredWorkingDays) * 100`. Standar hari kerja bawaan pabrik adalah **5 hari kerja (`MON,TUE,WED,THU,FRI`)** dengan **Sabtu & Minggu (`SAT,SUN`) otomatis Libur**, ditambah pengecualian kalender interaktif dari **Settings > Kalender Kerja & Libur** (`ReportSchedules`: global `HOLIDAY` untuk libur nasional/pabrik dan global `WORKDAY` untuk hari Sabtu/Minggu lembur, serta jadwal khusus per GL). Bila hari wajib upload = `0` (hari libur atau belum ada hari kerja aktif), nilai compliance mengembalikan `0%` (bukan `100%`) agar grafik & metrik tidak menampilkan capaian palsu saat belum ada input. Pada **Dashboard**, komponen perbandingan GL menampilkan **Ringkasan Per Shift (`shiftBreakdown`)**, **Grafik Perbandingan Capaian & Kepatuhan per GL (`charts.glComparison`)**, **Matriks Kepatuhan Upload Gambar Laporan Produksi per Tanggal (1 Bulan)** (`computeMonthlyUploadMatrix_`) dengan 2 status hasil upload (**Hijau = Sudah Upload**, **Silang Merah `✕` = Belum Upload**, ditambah indikator netral `-` Libur/Off dan `·` Belum Berjalan), kolom rekap `Upload`, `Belum`, `Patuh`, dan `Capaian`, klik sel hijau untuk melihat foto detail, filter Shift/Status/Pencarian, serta ekspor Excel matriks.

## Log Pembaruan Resmi
- **v2.25 (Visibilitas Capaian & Kepatuhan Masing-Masing GL & Shift pada Dashboard dan Compliance Analytics — GAS + Next.js):**
  - **Backend (`gas/code.gs`):** Memperbarui `handleGetDashboardData_()`, `computeMonthlyUploadMatrix_()`, `computeComplianceRange_()`, dan `handleGetComplianceAnalytics_()` untuk menghitung serta mengirim `shiftBreakdown` (ringkasan harian & bulanan per Shift), `dailyPhotoAchievementPct`, `monthlyAverageAchievementPct`, `totalPhotos` & `monthlyTargetPhotos` & `achievementPct` per GL di Matriks Bulanan, `charts.glComparison`, data capaian & kepatuhan bulanan pada `statusRows`, serta `averageAchievement`, `totalPhotos`, `totalTargetPhotos`, `highestAchievement`, dan `lowestAchievement` di Compliance Analytics; menaikkan prefix cache server menjadi `PRMS_V8_`.
  - **Frontend GAS & Next.js (`gas/app.html`, `src/types/prms.ts`, `src/components/ui/Badge.tsx`, `src/components/modules/DashboardModule.tsx`, `src/components/modules/ComplianceAnalyticsModule.tsx`):** Menambahkan kartu ringkasan **Per Shift (`Shift Blue` vs `Shift Red`)**, grafik horizontal **Perbandingan Capaian & Kepatuhan per Group Leader**, kolom **Capaian** pada Matriks Bulanan + Export Excel, kolom **Capaian Hari Ini** & **Kepatuhan Bulan Ini** pada tabel Status Monitoring GL, serta menyelaraskan kartu ringkasan, grafik perbandingan, tabel ranking, dan export Excel/PDF pada **Compliance Analytics**; menaikkan `STORAGE_PREFIX` GAS menjadi `prms_swr_v8_`.
- **v2.24 (Sinkronisasi Cache Server saat Klik Refresh Data — GAS + Next.js):**
  - **Backend (`gas/code.gs`):** Memperbarui `dispatchAction_()` pada action `getMasterData` dan `getWarmupBundle` agar memanggil `bumpDataVersion_()` ketika `payload.forceRefresh === true`, sehingga pembaruan manual di Google Sheets langsung terbaca saat tombol **Refresh Data** ditekan.
  - **Frontend (`gas/app.html`, `src/components/PrmsApp.tsx`):** Memperbarui tombol **Refresh Data** (`#refresh-data-btn` -> `silentWarmupSync(true, true)` dan `handleManualRefresh` -> `{ forceRefresh: true }`) agar membersihkan cache client sekaligus cache server GAS.
- **v2.23 (Target Foto Harian per Group Leader — Opsi B Informatif, GAS + Next.js):**
  - **Skema & Backend (`gas/setup.gs`, `gas/code.gs`):** Menambahkan kolom ke-12 `TargetPhotos` (`COL_GL.TARGET_PHOTOS = 11`) dengan auto-migrasi aman `ensureGlTargetPhotosColumn_()` dan `normalizeTargetPhotos_()` (default `1`), memperbarui `mapGroupLeaders_()`, `handleCrudGroupLeader_()`, `handleBulkUpsertGroupLeaders_()` (dukungan opsional kolom `TARGET FOTO` di Excel), menyertakan `targetPhotos` di payload Dashboard/Matriks/Monitoring, serta menaikkan prefix cache ke `PRMS_V7_`.
  - **Frontend GAS & Next.js (`gas/app.html`, `src/types/prms.ts`, `src/components/ui/Badge.tsx`, `src/components/modules/SettingsGroupLeaderPanel.tsx`, `src/components/modules/GroupLeaderModule.tsx`, `src/components/modules/UploadReportModule.tsx`, `src/components/modules/DashboardModule.tsx`, `src/components/modules/ReportMonitoringModule.tsx`):** Menambahkan kolom & modal input **Target Foto per Hari** di `Settings > Group Leader` (termasuk Export/Import Excel) dan `Group Leader Management`, indikator target/terunggah/sisa di Form Upload, tampilan rasio `foto / target` di Dashboard, Matriks Bulanan, dan Report Monitoring (serta export Excel/PDF), dan menaikkan `STORAGE_PREFIX` GAS ke `prms_swr_v7_`.
- **v2.22 (Teks Pengingat di Bawah Input Tanggal Laporan & Nama Group Leader pada Form Upload — GAS + Next.js):**
  - **Form Upload (`gas/app.html`, `src/components/modules/UploadReportModule.tsx`):** Menambahkan teks pengingat *"Pastikan pilih tanggal, bulan, tahun sesuai dengan Foto laporan produksi yang akan di UPLOAD"* di bawah kotak **Tanggal Laporan \*** dan *"Pilih Group Leader sesuai dengan Foto Laporan Produksi yang akan di Upload"* di bawah kotak **Nama Group Leader \***.
- **v2.21 (Hapus Tab Deadline & Shift, Standar 5 Hari Kerja Sen–Jum + Tanggalan Interaktif Kalender Kerja & Libur):**
  - **Penghapusan UI `Deadline & Shift` (`gas/app.html`, `gas/code.gs`, `src/types/prms.ts`, `src/components/AppShell.tsx`, `src/components/modules/SettingsModule.tsx`):** Menghapus sub-menu/tab **Deadline & Shift**, teks status `LATE`, input *Custom Deadline*, serta pemicu notifikasi berbasis deadline shift di `handleGetDashboardData_()` sambil tetap menjaga master `Shifts` (`Shift Blue` / `Shift Red`) di Data Base.
  - **Standar 5 Hari Kerja & Migrasi Aman (`gas/code.gs`, `gas/setup.gs`, `gas/app.html`, `src/components/modules/GroupLeaderModule.tsx`, `src/components/modules/SettingsGroupLeaderPanel.tsx`):** Mengubah default `RequiredDays` ke `MON,TUE,WED,THU,FRI` (Sabtu & Minggu otomatis Libur), menambahkan migrasi otomatis sekali jalan `ensureFiveDayWorkweekMigration_()` di `gas/code.gs` serta fungsi `migrasiHariKerjaSeninJumat()` di `gas/setup.gs`.
  - **Kalender Kerja & Libur Tanggalan Klik 1-Langkah (`gas/code.gs`, `gas/app.html`, `src/components/modules/SettingsModule.tsx`):** Mengganti form manual dengan grid kalender bulanan (`Sen–Min`) yang dapat diklik langsung untuk menukar status **Masuk Kerja ↔ Libur** (didukung `buildGlobalWorkdayMap_()`, pembaruan `isWorkingDayForGL_()`, `buildMonthCalendarIndicators_()`, `computeMonthlyUploadMatrix_()`, dan `op: 'toggleDate'` pada `handleCrudSchedule_()`), serta menaikkan prefix cache ke `PRMS_V6_` / `prms_swr_v6_`.
- **v2.20 (Input Tanggal Laporan Default Kosong & Wajib Pilih/Isi Sendiri pada Form Upload — GAS + Next.js):**
  - **Form Upload (`gas/app.html`, `src/components/modules/UploadReportModule.tsx`):** Menghapus pengisian otomatis `STATE.master.today` / `masterData.today` pada input **Tanggal Laporan \*** (`#up-date` / `reportDate`) menjadi kosong (`""`) secara default serta mengosongkan kembali nilainya setelah upload selesai agar pengguna memilih/mengisi tanggal secara sadar (tetap dilindungi validasi wajib isi di frontend & backend `handleCreateOrAppendReport_`).
  - **Kontras Ikon Kalender Dark Mode (`gas/styles.html`, `src/app/globals.css`):** Menambahkan `color-scheme: dark;` pada `.mes-input` agar ikon kalender bawaan browser pada `<input type="date">` tampak terang dan kontras di atas tema gelap.
- **v2.19 (Penyederhanaan Status Upload Jadi 2 Tanda: Hijau Sudah Upload & Silang Merah Belum Upload — Hilangkan Kuning):**
  - **Backend (`gas/code.gs`):** Menyederhanakan `handleGetDashboardData_()`, `handleCreateOrAppendReport_()`, `handleGetMonitoringData_()`, `handleGetReportDetail_()`, `handleGetReportHistory_()`, `computeComplianceRange_()`, dan `computeMonthlyUploadMatrix_()` agar seluruh laporan berfoto berstatus `DONE` (Hijau, termasuk kompatibilitas data historis `LATE`) dan hari kerja tanpa foto berstatus `PENDING` / `X` (Silang Merah), menghapus status kuning `LATE`/`PARTIAL`, serta menaikkan prefix cache server ke `PRMS_V5_`.
  - **Frontend GAS & Next.js (`gas/app.html`, `gas/styles.html`, `src/types/prms.ts`, `src/app/globals.css`, `src/components/ui/Badge.tsx`, `src/components/modules/DashboardModule.tsx`, `src/components/modules/ReportMonitoringModule.tsx`, `src/components/modules/ComplianceAnalyticsModule.tsx`):** Menghapus tanda/legenda/filter/CSS kuning (`mx-late`, `Upload Terlambat`, `Ada Upload Terlambat`, `Kuning = Terlambat/Sebagian`, dan kolom `Terlambat`), menyelaraskan badge status (`SUDAH UPLOAD` Hijau / `BELUM UPLOAD` Merah), mengganti kolom `Terlambat` di Compliance Analytics dengan `Belum Upload`, serta menaikkan `STORAGE_PREFIX` GAS ke `prms_swr_v5_`.
- **v2.18 (Penghapusan Kotak "Lupa Akun atau Password?" di Login & Penyelarasan Istilah "Data Base"):**
  - **Hapus Panduan Login (`src/components/LoginView.tsx`, `gas/index.html`):** Menghapus seluruh blok kotak *"Lupa Akun atau Password?"* dari halaman/modal login Next.js maupun `#admin-login-modal` Google Apps Script agar antarmuka login lebih bersih dan tidak menampilkan struktur tabel/kolom internal.
  - **Penyelarasan Istilah "Data Base" (`src/components/LoginView.tsx`, `src/components/modules/ReportMonitoringModule.tsx`, `gas/code.gs`):** Mengganti teks antarmuka & pesan error/audit `Google Sheets` menjadi `Data Base` (`Sinkronisasi Data Base & Google Drive Storage`, `Data aktual langsung dari Data Base & Drive`, pesan validasi/log `ResetPassword` di `handleLogin_()`).
- **v2.17 (Pemulihan Akun & Reset Password Mandiri dari Data Base Tab `Users` — Opsi A):**
  - **Skema & Safe Migration (`gas/setup.gs`):** Menambahkan kolom indeks `10` (`ResetPassword`, diformat plain text `@`) pada `PRMS_SCHEMA.Users`, `seedInitialMasterData_()`, dan `resetAkunAdmin()` secara non-destruktif tanpa menggeser indeks `0..9`.
  - **Autentikasi & Sinkronisasi Otomatis (`gas/code.gs`):** Menambahkan `COL_USERS.RESET_PASSWORD = 10` dan `ensureUsersResetColumn_()`, memperbarui `handleLogin_()` (dengan `LockService`, `SpreadsheetApp.flush()`, `bumpDataVersion_()`, dan pencatatan `AuditLogs` `RESET_PASSWORD_SHEET`) agar saat kolom `ResetPassword` di Data Base diisi password baru (min. 6 karakter) dan dicocokkan saat login, password baru otomatis di-hash ke `PasswordHash` + `Salt` dan sel `ResetPassword` langsung dikosongkan kembali, serta memperbarui `handleCrudUser_()` untuk konsistensi 11 kolom.
- **v2.16 (Multi-Select Photo Picker Galeri & Manajemen Antrean Upload Foto — Next.js + GAS):**
  - **Upload Galeri Multi-Pilih (`src/components/modules/UploadReportModule.tsx`, `gas/app.html`):** Mengubah `accept` input **Pilih dari Galeri / File** (dan input ganti foto) dari daftar ekstensi spesifik menjadi `accept="image/*"` (`multiple`) agar perangkat HP Android/iOS langsung memicu *System Photo Picker* dengan mode tandai/centang banyak foto sekaligus, serta memperbarui `isSupportedImageFile()` agar menerima `image/*` dan ekstensi gambar umum untuk dinormalisasi oleh `compressImageToMaxBytes()`.
  - **Ringkasan Antrean & Deteksi WebView (`src/components/modules/UploadReportModule.tsx`, `gas/app.html`):** Menambahkan bar ringkasan antrean (`Antrean Foto (N foto siap upload)`), indikator progres saat memproses banyak foto sekaligus (`processingCount`), tombol **Hapus Semua**, serta menyelaraskan banner peringatan *in-app browser* (WhatsApp/MedSos) di Next.js agar pengguna membuka di Chrome/Safari.
- **v2.15 (Penyelarasan Penuh Next.js `src/` dengan GAS v2.14 + Pipeline Otomatisasi GitHub Actions / `clasp`):**
  - **Branding & Logo (`src/components/BrandLogo.tsx`, `src/app/globals.css`, `src/components/AppShell.tsx`, `src/components/LoginView.tsx`, `src/app/layout.tsx`):** Mengganti ikon pabrik & `PRMS ENTERPRISE` menjadi logo emblem PT Nusa Toyotetsu (Canvas crop teks + `.prms-logo-glow`) dan judul `PRMS WELDING PLANT 2` / `Dept. Welding Plant 2` di sidebar desktop, header mobile, login panel, dan metadata title, serta menambahkan sub-menu expandable di bawah `Settings`.
  - **Group Leader, Settings Excel, ZIP & Drive Sync (`src/components/modules/SettingsGroupLeaderPanel.tsx`, `src/components/modules/SettingsModule.tsx`, `src/components/modules/GroupLeaderModule.tsx`, `src/components/DownloadZipModal.tsx`, `src/components/SyncDriveButton.tsx`, `src/components/modules/ReportMonitoringModule.tsx`, `src/components/modules/ReportHistoryModule.tsx`, `src/components/PrmsApp.tsx`, `src/lib/export-utils.ts`, `src/types/prms.ts`):** Menambahkan tab `Settings > Group Leader` lengkap dengan upload/download Excel `NIK/NAMA/SHIFT` (`@` text format untuk NIK 5 digit), tombol Delete GL berproteksi relasi, modal **Unduh ZIP** (`downloadGlUploadsZip`), serta tombol **Sinkronkan Foto Drive** (`syncDeletedDriveImages`) tanpa menghapus fitur yang sudah ada.
  - **Pipeline Sinkronisasi (`gas/appsscript.json`, `.clasp.json.example`, `.github/workflows/gas-sync.yml`, `.gitignore`):** Menyiapkan manifest GAS dan workflow GitHub Actions berbasis `@google/clasp` untuk otomatisasi `push_to_gas` / `deploy` saat `git push` ke `main` serta opsi manual `pull_from_gas`.
- **v2.14 (Pembuatan & Integrasi App Icon PRMS Welding Plant 2 — Konsep B):**
  - **Aset Icon (`public/icons/prms-icon-{32,64,180,192,512}.png`, `public/favicon.ico`):** Membuat dan mengonversi app icon khusus PRMS Welding Plant 2 (Deep Navy + clipboard-perisai Electric Blue + garis pulse-elektroda & percikan Crimson Red, tanpa teks agar tajam di ukuran kecil).
  - **Next.js App Router (`src/app/icon.png`, `src/app/apple-icon.png`, `src/app/manifest.ts`):** Memasang favicon, `apple-touch-icon`, dan Web App Manifest (`PRMS Welding Plant 2`) untuk dukungan shortcut layar utama HP / PWA.
  - **Google Apps Script (`gas/index.html`, `gas/code.gs`):** Menambahkan `<meta name="theme-color">`, `<link rel="icon">`, dan `<link rel="apple-touch-icon">` (PNG 64×64 base64) pada `gas/index.html`, serta helper `getOptionalFaviconUrl_()` pada `doGet()` di `gas/code.gs` yang membaca Script Property `PRMS_FAVICON_URL` (opsional URL publik `.png`/`.ico`) untuk memanggil `.setFaviconUrl(...)` secara aman.
- **v2.13 (Pemotongan Teks "PT NUSA TOYOTETSU" pada Logo):**
  - **Shell (`gas/index.html`):** Memperbarui `processLogoImg()` untuk mendeteksi celah baris kosong antara emblem (N biru + sayap abu-abu + garis merah) dan teks `PT NUSA TOYOTETSU` di bawahnya, lalu memotong bagian teks sehingga hanya emblem murni transparan dengan `.prms-logo-glow` yang tampil.
- **v2.12 (Logo Transparan Tanpa Kotak Putih/Background Hitam + Efek Shadow Cahaya Mewah):**
  - **Shell & Gaya (`gas/index.html`, `gas/styles.html`):** Menghapus kotak putih (`bg-white/95`) dan border pada logo, menyesuaikan ukuran *landscape* proporsional di kepala sidebar & header HP, menambahkan pemroses Canvas (`processLogoImg()`) dengan `crossOrigin="anonymous"` dan *fallback* `mix-blend-mode: screen` (`.prms-logo-blend`) untuk menghapus background hitam menjadi transparan murni (PNG Alpha), serta menambahkan efek cahaya tepi mengikuti kontur logo (`.prms-logo-glow` + aura cahaya lembut).
- **v2.11 (Penggantian Logo Aplikasi di `gas/index.html`):**
  - **Shell (`gas/index.html`):** Mengganti ikon pabrik SVG di kepala `#app-sidebar` serta menambahkan logo ringkas (`lg:hidden`) di `<header>` untuk layar HP/tablet menggunakan gambar Google Drive (`1CqW0KoB0ohRTs6KZpkz6suc4y2l3igWr` via `lh3.googleusercontent.com` + *fallback* `drive.google.com/thumbnail`).
- **v2.10 (Fokus Deployment 100% Google Apps Script & Perbaikan Ketukan Langsung Kamera HP di `gas/app.html`):**
  - **Frontend (`gas/app.html`):** Mengganti pola `<button>` + `class="hidden"` + `JS .click()` menjadi `<label>` pembungkus `<input>` transparan (`opacity-0`) untuk **Ambil Foto (Kamera HP)** (`#up-camera-label` -> `#up-camera-input`) dan **Pilih dari Galeri / File** (`#up-gallery-label` -> `#up-file-input`), menambahkan modal **Kamera Live (Web)** (`openLiveCameraModal()` via `openModal(..., onCleanup)` + `ACTIVE_MODAL_CLEANUP` di `closeModal()`) dengan penanganan pesan fallback bila iframe memblokir `getUserMedia()`, serta menambahkan banner deteksi *in-app browser* (WhatsApp/MedSos).
  - **Aturan Deployment (`prd.md`):** Mengunci target pembaruan & deployment utama hanya pada folder `gas/` (Google Apps Script New Version), tanpa deploy langsung ke Vercel kecuali diminta.
- **v2.9 (Penyelarasan Tampilan Vercel dengan Versi GAS & Perbaikan Grafik Kepatuhan di HP):**
  - **Navigasi & Gaya (`src/components/AppShell.tsx`, `src/app/globals.css`, `src/components/ui/Badge.tsx`):** Menyamakan navigasi HP dan PC menjadi **Sidebar Slide-Over** (tombol hamburger di header kiri `< 1024px`, panel geser kiri + backdrop, tutup otomatis saat klik menu/`Escape`, footer `Developed by : Wakhid K`), serta menambahkan `ShiftBadge`, `normalizeNikClient()`, dan CSS matriks kepatuhan bulanan.
  - **Dashboard & Grafik HP (`src/types/prms.ts`, `src/components/PrmsApp.tsx`, `src/components/modules/DashboardModule.tsx`, `src/components/modules/ComplianceAnalyticsModule.tsx`):** Menambahkan `min-w-0` dan tinggi eksplisit (`height={250}`) pada `<ResponsiveContainer>` agar seluruh grafik kepatuhan tampil stabil di HP, serta menyelaraskan **Matriks Kepatuhan Upload Gambar Laporan Produksi per Tanggal (1 Bulan)** lengkap dengan filter bulan/shift/kepatuhan/cari, klik sel lihat foto detail, baris total harian, dan **Export Excel Matriks**.
- **v2.8 (Frontend Vercel Bebas Blokir Iframe GAS untuk Kamera HP & Kamera Live Web):**
  - **Backend (`gas/code.gs`):** Memperbarui `doPost(e)` agar menerima `actorUserId: 'PUBLIC-GL'` (dilindungi `PRMS_API_SECRET` dan whitelist `isPublicGlAllowedAction_()`) sehingga frontend Next.js/Vercel dapat langsung melayani mode Group Leader tanpa login.
  - **API & Auth Frontend (`src/types/prms.ts`, `src/app/api/gas/route.ts`, `src/app/api/image/[fileId]/route.ts`, `src/components/AppShell.tsx`, `src/components/LoginView.tsx`, `src/components/PrmsApp.tsx`):** Menyelaraskan mode `PUBLIC_GL` (langsung buka menu **Upload Production Report** tanpa layar login pemblokir) dan menambahkan modal **Login Admin** di dalam aplikasi.
  - **Upload Kamera HP & Live Camera (`src/components/modules/UploadReportModule.tsx`):** Menyelaraskan form upload ringkas (**Tanggal Laporan** + **Nama Group Leader** terkelompok per shift aktif), menambahkan input ketukan langsung `<label>` + `<input accept="image/*" capture="environment">` (`opacity-0`, tanpa `display: none` / JS `.click()`), modal **Kamera Live (Web)** berbasis `navigator.mediaDevices.getUserMedia()` (dengan *switch* kamera belakang/depan & jepret beruntun), input galeri `multiple` + *drag & drop*, serta normalisasi & kompresi otomatis ke `JPG/PNG/WEBP` `<= 1 MB`.
- **v2.7 (Upload Foto Langsung dari Kamera HP & Galeri pada Menu Upload):**
  - **Frontend (`gas/app.html`):** Menambahkan tombol **Ambil Foto (Kamera HP)** (`#up-camera-btn` -> `#up-camera-input` dengan `accept="image/*" capture="environment"`) berdampingan dengan tombol **Pilih dari Galeri / File** (`#up-gallery-btn` -> `#up-file-input` `multiple`) dan dukungan *drag & drop* pada `#up-dropzone`, memperbarui `#up-replace-input` agar dapat memilih kamera maupun galeri saat ganti foto, serta menambahkan helper `isSupportedImageFile()`, `resolveUploadFileName()`, `buildCameraFileName()`, `prepareUploadImage()`, dan peningkatan `compressImageToMaxBytes()` agar foto hasil kamera HP (termasuk MIME kosong/non-standar dan nama generik) otomatis ternormalisasi ke `JPG` `<= 1 MB`.
- **v2.6 (Matriks Kepatuhan Upload Gambar per Tanggal 1 Bulan di Dashboard):**
  - **Backend (`gas/code.gs`):** Menambahkan `computeMonthlyUploadMatrix_()` pada `handleGetDashboardData_()` (mendukung parameter opsional `matrixMonth` berformat `YYYY-MM`, status per tanggal `D/L/P/X/O/F`, ringkasan per GL & total harian per tanggal, diurutkan dari jumlah tidak upload terbanyak) serta menaikkan prefix cache server ke `PRMS_V4_`.
  - **Frontend & Gaya (`gas/app.html`, `gas/styles.html`):** Mengubah kartu *Perbandingan Kepatuhan per GL* di Dashboard menjadi matriks lebar penuh **Kepatuhan Upload Gambar Laporan Produksi per Tanggal (1 Bulan)** dengan kolom nama GL menempel (*sticky*), pemilih bulan, filter Shift, filter status (`Semua` / `Pernah Tidak Upload` / `Ada Terlambat` / `100% Patuh`), pencarian nama/NIK, klik sel hijau/kuning langsung membuka modal detail foto, baris total harian per tanggal, tombol **Export Excel Matriks**, serta menaikkan `STORAGE_PREFIX` ke `prms_swr_v4_`.
- **v2.5 (Sidebar Responsif Slide-Over untuk Mode HP & Tablet):**
  - **Shell & Gaya (`gas/index.html`, `gas/styles.html`):** Mengubah sidebar `#app-sidebar` dari tersembunyi di `< lg` menjadi panel geser dari kiri (*slide-over drawer*) di layar HP & Tablet (`< 1024px`) dan tetap statis di Desktop (`>= 1024px`), lengkap dengan `#sidebar-backdrop`, tombol buka `#mobile-sidebar-toggle` di `<header>`, serta tombol tutup `#sidebar-close-btn` di kepala sidebar.
  - **Interaksi (`gas/app.html`):** Menambahkan `openMobileSidebar()`, `closeMobileSidebar()`, `toggleMobileSidebar()`, serta penutupan otomatis sidebar saat memilih menu/sub-menu, klik `Login/Logout Admin`, klik backdrop, atau menekan tombol `Escape`.
- **v2.4 (Penyelarasan Input Login Next.js/Vercel dengan Username/Email Backend):**
  - **Frontend (`src/components/LoginView.tsx` & `src/app/api/auth/login/route.ts`):** Mengubah input login dari `type="email"` menjadi `type="text"` (`User / Email Pengguna`, placeholder `ADMIN atau admin@prms.id`, `autoComplete="username"`) beserta pesan validasi agar dapat menerima username non-email seperti `ADMIN` hasil `resetAkunAdmin()` maupun alamat email standar.
- **v2.3 (Label Kredit Pengembang di Footer Sidebar):**
  - **Shell (`gas/index.html`):** Menambahkan keterangan `Developed by : Wakhid K` pada bagian bawah sidebar desktop.
- **v2.2 (Sinkronisasi Foto Google Drive Terhapus & Standar Ukuran Maksimal 1 MB + Auto-Kompresi):**
  - **Backend (`gas/code.gs`):** Menurunkan `MAX_IMAGE_BYTES` menjadi `1 * 1024 * 1024` (1 MB), menambahkan validasi `file.isTrashed()` & error `notFoundInDrive` di `handleGetDriveImage_`, menambahkan endpoint Admin `syncDeletedDriveImages` beserta fungsi GAS `sinkronkanFotoDriveTerhapus()` untuk membersihkan baris yatim `ReportImages` & `ProductionReports`, serta menaikkan prefix cache server ke `PRMS_V3_`.
  - **Frontend (`gas/app.html`):** Menambahkan kompresi otomatis HTML5 Canvas (`compressImageToMaxBytes`) hingga `<= 1 MB`, menaikkan versi cache (`prms_swr_v3_` & `prms-img-v2`), membersihkan cache gambar otomatis saat file Drive hilang/dihapus, dan menambahkan tombol **Sinkronkan Foto Drive** (khusus `ADMIN`) di menu **Report Monitoring** dan **Report History**.
  - **Arsip Next.js (`src/components/modules/UploadReportModule.tsx`):** Menyelaraskan `MAX_FILE_BYTES = 1 * 1024 * 1024` dan menambahkan auto-kompresi Canvas `<= 1 MB`.
- **v2.1 (Perbaikan Nilai Fallback Compliance Hari Libur/Minggu Menjadi `0%`):**
  - **Backend (`gas/code.gs`):** Mengubah nilai fallback saat `reqGLs === 0`, `requiredTodayCount === 0`, dan `reqCount === 0` dari `100` menjadi `0` pada `computeDailySeries_`, `handleGetDashboardData_`, dan `computeComplianceRange_`, serta menaikkan prefix cache server (`PRMS_V2_`) di `getServerCached_`/`setServerCached_` agar cache lama langsung ter-invalidasi.
  - **Frontend (`gas/app.html`):** Menaikkan `STORAGE_PREFIX` ke `prms_swr_v2_` agar cache `localStorage` lama di browser klien tidak lagi menampilkan batang `100%` usang.
- **v2.0 (Arsitektur Zero-Loading, Server Bootstrap, SWR Cache, Optimistic UI & Background Upload):**
  - **Backend (`gas/code.gs`):** Menambahkan *per-execution memoization* (`REQ_SS_CACHE_`, `REQ_ROWS_CACHE_`), cache server berversi (`CacheService.getScriptCache()` via `PRMS_DATA_VER` dengan invalidasi otomatis di `dispatchAction_` saat mutasi), penyuntikan *bootstrap data* langsung saat `doGet()` (`getInitialBootstrapJson_()`), dan endpoint gabungan `getWarmupBundle`.
  - **Shell & Gaya (`gas/index.html`, `gas/styles.html`):** Menambahkan `window.__PRMS_BOOTSTRAP__`, `defer` pada script library eksternal, indikator sinkronisasi non-blocking di header (`#sync-dot`, `#sync-badge`), kapsul progres upload latar belakang non-blocking (`#bg-upload-pill`), dan animasi `.skeleton-shimmer` untuk gambar Drive.
  - **Frontend (`gas/app.html`):** Menghapus seluruh layar pemblokir `loadingHtml()` di semua modul, menerapkan *Stale-While-Revalidate* (`swrFetch` dengan RAM + `localStorage`), instan boot untuk `PUBLIC_GL` maupun sesi `ADMIN` (`prms_admin_user`), *Optimistic UI* (`commitOptimisticMaster`) dengan rollback otomatis pada seluruh mutasi CRUD, pembukaan modal detail laporan instan dari cache (`findCachedReportById`) + cache gambar `CacheStorage` (`prms-img-v1`), pengecekan duplikasi upload instan dari cache lokal, dan *Background Upload Manager* yang membebaskan pengguna berpindah menu saat foto sedang diunggah.
- **v1.9 (Pemulihan Akun Admin Non-Destruktif `resetAkunAdmin()`):**
  - Menambahkan fungsi `resetAkunAdmin()` di `gas/setup.gs` untuk memulihkan/mengatur ulang akun Admin (`User: ADMIN`, `Password: Admin@123` terenkripsi `SHA-256 + Salt` yang valid, `Role: ADMIN`, `IsActive: TRUE`) secara aman tanpa menghapus data laporan maupun foto.
- **v1.8 (Pencocokan Fleksibel Login User Admin):**
  - Memperbarui `handleLogin_` di `gas/code.gs` agar input **User** dapat mencocokkan nilai persis kolom `Email/User` (`admin@prms.id`), prefix sebelum `@` (`admin`/`ADMIN`), `UserId` (`USR-001`), maupun `FullName` secara *case-insensitive*, sambil tetap memvalidasi hash password `SHA-256 + Salt` dan pembatasan `adminOnly`.
  - Memperbarui placeholder input `#login-email` di `gas/index.html` menjadi `admin atau admin@prms.id`.
- **v1.7 (Penyesuaian Label Antarmuka "User" & "Data Base"):**
  - Mengganti label & pesan input `Email` pada modal Login Admin (`gas/index.html`), form/tabel User & Group Leader (`gas/app.html`), serta pesan validasi login/user (`gas/code.gs`) menjadi `User`, dan mengubah tipe input dari `type="email"` menjadi `type="text"` agar menerima nama user maupun alamat email.
  - Mengganti seluruh teks tampilan pengguna yang merujuk ke `Google Sheet` / `Google Sheets` maupun `Google Drive` / `Drive` pada `gas/app.html` dan pesan error di `gas/code.gs` menjadi `Data Base` (tanpa mengubah nama kolom sheet atau API internal Google Apps Script agar data existing tetap aman).
- **v1.6 (Akses Langsung GL Tanpa Login & Login Admin di Dalam App):**
  - Menghapus layar login pemblokir awal (`#login-view`) di `gas/index.html` dan menggantinya dengan `#admin-login-modal` di dalam aplikasi yang dapat diakses lewat tombol **Login Admin** di header, sidebar desktop, dan drawer mobile.
  - Mengubah inisialisasi di `gas/app.html` agar GL langsung masuk ke aplikasi dalam mode `PUBLIC_GL` dengan halaman awal **Upload Production Report** (dropdown Nama GL terbuka dengan opsi placeholder wajib pilih) serta akses ke Dashboard, Monitoring, History, dan Analytics; sementara menu **Settings** (5 sub-menu), **Group Leader Management**, **User Management**, **Unduh ZIP**, dan **Hapus Laporan** hanya tampil dan aktif untuk `ADMIN`.
  - Memperbarui `gas/code.gs` dengan aktor `PUBLIC_GL` untuk whitelist aksi baca operasional & upload tanpa token, menolak login selain `ADMIN` di `apiLogin`/`handleLogin_` (`adminOnly: true`), membatasi `apiVerifySession` hanya untuk `ADMIN`, serta tetap memblokir seluruh endpoint Admin jika belum ada token sesi Admin yang valid.
- **v1.5 (NIK 5 Digit Plain Text, Pewarnaan Shift Red/Blue Lintas-Modul & Fitur Delete GL):**
  - Menambahkan normalisasi NIK 5 digit dengan nol di depan (`normalizeNik_` di `gas/code.gs`, `normalizeNikClient` di `gas/app.html`, format Plain Text `@` sebelum `setValues()` di Google Sheets, `raw: false` saat baca Excel, format `@` pada `exportExcel`, serta fungsi `migrasiFormatNik5Digit()` di `gas/setup.gs`).
  - Memperbaiki `shiftBadgeHtml()` di `gas/app.html` & kontras `.badge-shift-red`/`.badge-shift-blue` di `gas/styles.html` agar `Shift Red` tampil merah dan `Shift Blue` tampil biru, lalu menyelaraskannya di `Settings > Group Leader`, `Group Leader`, `Dashboard`, `Report Monitoring`, `Report History`, dan `Compliance Analytics`.
  - Menambahkan fitur **Delete** Group Leader di `Settings > Group Leader` dan menu `Group Leader` (`gas/app.html`) beserta endpoint `op: 'delete'` di `handleCrudGroupLeader_` (`gas/code.gs`) dengan proteksi relasi terhadap `ProductionReports`, `ReportImages`, dan `Users`, `LockService`, `SpreadsheetApp.flush()`, serta pencatatan `AuditLogs`.
- **v1.4 (Sub-Menu Settings > Group Leader & Upload Excel NIK/NAMA/SHIFT):**
  - Menambahkan sub-menu sidebar expandable di bawah menu **Settings** (`Group Leader`, `Deadline & Shift`, `Kalender Libur & Jadwal`, `Department & Area`, `Audit Logs`) pada `gas/app.html` dan `gas/styles.html` (beserta akses cepat di drawer mobile).
  - Menambahkan halaman **Settings > Group Leader** (`drawSettingsGroupLeaders`) yang menampilkan ringkasan Shift BLUE/RED, tabel `NIK`, `NAMA`, dan `SHIFT (RED/BLUE)`, filter/pencarian, serta form tambah/edit ringkas (`openSettingsGLForm`).
  - Menambahkan fitur **Upload Excel (`.xlsx` / `.xls` / `.csv`)** dan **Download Excel Data GL** berbasis SheetJS untuk menambah maupun mengubah `NAMA` dan `SHIFT (RED/BLUE)` menggunakan `NIK` sebagai kunci pencocokan unik, lengkap dengan tabel pratinjau (`TAMBAH`, `UBAH`, `SAMA`, `ERROR`) dan endpoint backend `bulkUpsertGroupLeaders` di `gas/code.gs` (`LockService` + `SpreadsheetApp.flush()` + `AuditLogs`). Email pada penambahan GL di `handleCrudGroupLeader_` juga dibuat opsional dan dicek terhadap duplikasi NIK.
- **v1.3 (Form Upload Ringkas & Shift Blue / Shift Red):**
  - Menyederhanakan form upload (`gas/app.html`) menjadi hanya **Tanggal Laporan**, **Nama Group Leader** (dikelompokkan per **Shift Blue** dan **Shift Red** via `<optgroup>`), dan area upload foto (menghapus `Department`, `Production Area`, `Shift`, `Kategori Laporan`, dan `Keterangan`).
  - Menyesuaikan `handleCheckExistingReport_` dan `handleCreateOrAppendReport_` di `gas/code.gs` agar mengisi metadata otomatis dari profil master `GroupLeaders` dan mengecek duplikasi berdasarkan `GlId + ReportDate`.
  - Mengubah master shift default di `gas/setup.gs` menjadi **Shift Blue** (`SHF-01`) dan **Shift Red** (`SHF-02`), menambahkan `migrasiKeShiftBlueRed()`, serta memfilter dropdown/kartu shift aktif di `gas/app.html`.
- **v1.2 (Welding Plant 2 & Unduh Hasil Upload ZIP):**
  - Menyelaraskan master data dan UI khusus untuk **Departemen Welding Plant 2** (`DEPT-01: WLD2`) beserta `migrasiKeWeldingPlant2()` di `gas/setup.gs`.
  - Menambahkan endpoint `downloadGlUploadsZip` di `gas/code.gs` dan modal **Unduh Hasil Upload (ZIP)** di menu Report Monitoring & Report History (`gas/app.html`) khusus `ADMIN` & `MANAGEMENT` dengan 2 pilihan (`Unduh GL` dan `Unduh GL Berdasarkan Tanggal`).
- **v1.1 (Full Google Apps Script Modular UI):**
  - Menambahkan tampilan web lengkap langsung di Google Apps Script Web App (`gas/index.html`, `gas/styles.html`, `gas/app.html`) dan memperbarui `doGet()` + wrapper `apiLogin`/`apiCall`/`apiVerifySession`/`apiLogout` di `gas/code.gs` agar URL `.../exec` langsung menampilkan Login & 8 menu PRMS (Chart.js, SheetJS Excel, jsPDF, cache memori klien, tanpa nested template literals).
- **v1.0 (Initial Build Implemented):**
  - Backend Google Apps Script (`gas/setup.gs` + `gas/code.gs`): 11 tab Google Sheets tanpa underscore, penyimpanan foto berjenjang Google Drive (`PRODUCTION_REPORTS/GL_XXX_NAMA/TAHUN/MM_BULAN/DD_BULAN/IMG_XXX.ext`), RBAC & isolasi GL, LockService, SHA-256 + Salt auth, kalkulasi status & compliance otomatis.
