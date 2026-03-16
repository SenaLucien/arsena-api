# Arsena API — Deploy Guide (dari HP)

## 📁 Struktur File

```
arsena-api/
├── server.js        ← Backend utama
├── package.json
├── .env.example     → copy jadi .env
├── .gitignore
└── README.md
```

---

## 🚀 Cara Deploy ke Railway dari HP

### Step 1 — Push ke GitHub

1. Buka **github.com** di HP
2. Buat repo baru → nama: `arsena-api` → Create
3. Upload semua file ini ke repo tersebut

### Step 2 — Deploy ke Railway

1. Buka **railway.app** → Login with GitHub
2. **New Project** → **Deploy from GitHub repo**
3. Pilih repo `arsena-api` → Deploy
4. Tunggu ~1 menit sampai status **Active** ✅

### Step 3 — Set Environment Variable

Di Railway dashboard → project kamu:
1. **Variables** → Add Variable
   ```
   PORT = 3000
   HOST = https://api.arsena.my.id
   ```

### Step 4 — Pasang Custom Domain

1. Railway dashboard → **Settings** → **Domains**
2. Klik **Custom Domain** → ketik `api.arsena.my.id`
3. Railway kasih CNAME record, contoh:
   ```
   xxxxxxx.up.railway.app
   ```
4. Buka **Cloudflare** → DNS → Add Record:
   ```
   Type   : CNAME
   Name   : api
   Target : xxxxxxx.up.railway.app
   Proxy  : OFF (grey cloud)
   ```
5. Tunggu ~5 menit → domain aktif ✅

### Step 5 — Update depsen.html

Buka `depsen.html`, cari bagian ini dan ganti:
```js
const API_URL = 'https://api.arsena.my.id'
const CDN_URL = 'https://arsena.my.id'
```
Lalu re-deploy ke Vercel.

---

## 📡 API Endpoints

| Method | Endpoint | Fungsi |
|--------|----------|--------|
| GET    | `/`              | Info API |
| POST   | `/upload`        | Upload file |
| GET    | `/img/:filename` | Serve file |
| GET    | `/s/:sid`        | Short link |
| GET    | `/file/:uid`     | Info file |
| DELETE | `/file/:uid`     | Hapus file |
| GET    | `/stats`         | Statistik |

---

## 🤖 Contoh Bot WhatsApp (Baileys)

```js
const FormData = require('form-data')
const axios    = require('axios')
const fs       = require('fs')

async function uploadToArsena(filePath) {
  const form = new FormData()
  form.append('file', fs.createReadStream(filePath))
  form.append('expire', 'never')

  const { data } = await axios.post(
    'https://api.arsena.my.id/upload',
    form,
    { headers: form.getHeaders() }
  )
  return data.url // https://api.arsena.my.id/img/xxx.jpg
}
```

---

*© Arsena — arsena.my.id*
