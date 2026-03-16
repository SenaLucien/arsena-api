'use strict'

/**
 * ╔══════════════════════════════════════════════╗
 * ║   Arsena — API Server                        ║
 * ║   api.arsena.my.id  |  Node.js + Express     ║
 * ╚══════════════════════════════════════════════╝
 */

require('dotenv').config()

const express  = require('express')
const multer   = require('multer')
const cors     = require('cors')
const helmet   = require('helmet')
const morgan   = require('morgan')
const path     = require('path')
const fs       = require('fs')
const { v4: uuidv4 } = require('uuid')

const app  = express()
const PORT = process.env.PORT || 3000
const HOST = process.env.HOST || 'https://api.arsena.my.id'

// ─── Buat folder uploads ───────────────────────────────────────────
const UPLOAD_DIR = path.join(__dirname, 'uploads')
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true })

// ─── In-memory store ───────────────────────────────────────────────
const store = new Map()

// ─── Allowed MIME ──────────────────────────────────────────────────
const ALLOWED = new Set([
  'image/jpeg', 'image/png', 'image/gif',
  'image/webp', 'image/svg+xml', 'image/bmp',
  'application/pdf', 'application/zip',
  'application/x-zip-compressed',
  'video/mp4', 'video/quicktime'
])

const MAX_SIZE = 50 * 1024 * 1024 // 50MB

// ─── Expire map ────────────────────────────────────────────────────
const EXPIRE = {
  '1d':  86400000,
  '7d':  604800000,
  '30d': 2592000000,
  '1y':  31536000000,
  'never': null
}

// ─── Multer ────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename:    (_, file, cb) => {
    const id  = uuidv4().replace(/-/g, '').slice(0, 18)
    const ext = path.extname(file.originalname).toLowerCase() || '.bin'
    cb(null, `${id}${ext}`)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_, file, cb) =>
    ALLOWED.has(file.mimetype)
      ? cb(null, true)
      : cb(new Error(`Tipe file tidak diizinkan: ${file.mimetype}`))
})

// ─── Helpers ───────────────────────────────────────────────────────
const fmtSize = b => {
  if (b < 1024)       return `${b} B`
  if (b < 1048576)    return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1048576).toFixed(1)} MB`
}
const shortId = () => Math.random().toString(36).slice(2, 10)

// ══════════════════════════════════════════════
// MIDDLEWARE
// ══════════════════════════════════════════════
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'DELETE', 'OPTIONS'] }))
app.use(morgan('dev'))
app.use(express.json())

// Serve file statis → /img/namafile.jpg
app.use('/img', express.static(UPLOAD_DIR, {
  maxAge: '365d',
  setHeaders: res =>
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
}))

// ══════════════════════════════════════════════
// ROUTES
// ══════════════════════════════════════════════

// GET / — info API
app.get('/', (_, res) => {
  res.json({
    name:    'Arsena API',
    version: '1.0.0',
    status:  'online ✅',
    host:     HOST,
    endpoints: {
      'POST   /upload'       : 'Upload file → return URL',
      'GET    /img/:filename': 'Serve file',
      'GET    /s/:sid'       : 'Short link redirect',
      'GET    /file/:uid'    : 'Info file',
      'DELETE /file/:uid'    : 'Hapus file',
      'GET    /stats'        : 'Statistik'
    }
  })
})

// GET /stats
app.get('/stats', (_, res) => {
  const entries   = [...store.values()].filter(v => !v.ref)
  const totalSize = entries.reduce((s, f) => s + f.size, 0)
  res.json({
    success:    true,
    totalFiles: entries.length,
    totalSize:  fmtSize(totalSize),
    totalBytes: totalSize
  })
})

// POST /upload
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file)
    return res.status(400).json({ success: false, error: 'Tidak ada file.' })

  const expire = EXPIRE[req.body.expire] !== undefined
    ? req.body.expire : 'never'

  const uid  = path.parse(req.file.filename).name
  const sid  = shortId()
  const rec  = {
    uid, sid,
    name:      req.file.originalname,
    filename:  req.file.filename,
    mime:      req.file.mimetype,
    size:      req.file.size,
    expire,
    createdAt: Date.now(),
    expiresAt: EXPIRE[expire] ? Date.now() + EXPIRE[expire] : null,
    ref:       false
  }

  store.set(uid, rec)
  store.set(`s:${sid}`, { ref: true, uid })

  const url   = `${HOST}/img/${req.file.filename}`
  const short = `${HOST}/s/${sid}`

  console.log(`[UPLOAD] ${req.file.originalname} (${fmtSize(req.file.size)}) → ${url}`)

  res.json({
    success:   true,
    url,
    short,
    uid,
    name:      req.file.originalname,
    filename:  req.file.filename,
    size:      req.file.size,
    sizeText:  fmtSize(req.file.size),
    mime:      req.file.mimetype,
    expire,
    expiresAt: rec.expiresAt ? new Date(rec.expiresAt).toISOString() : null,
    createdAt: new Date(rec.createdAt).toISOString()
  })
})

// GET /s/:sid — short link redirect
app.get('/s/:sid', (req, res) => {
  const ref  = store.get(`s:${req.params.sid}`)
  const info = ref ? store.get(ref.uid) : null
  if (!info)
    return res.status(404).json({ success: false, error: 'Link tidak ditemukan.' })
  if (info.expiresAt && Date.now() > info.expiresAt)
    return res.status(410).json({ success: false, error: 'Link kadaluarsa.' })
  res.redirect(`${HOST}/img/${info.filename}`)
})

// GET /file/:uid — detail info
app.get('/file/:uid', (req, res) => {
  const info = store.get(req.params.uid)
  if (!info || info.ref)
    return res.status(404).json({ success: false, error: 'File tidak ditemukan.' })
  res.json({
    success:   true,
    uid:       info.uid,
    name:      info.name,
    url:       `${HOST}/img/${info.filename}`,
    short:     `${HOST}/s/${info.sid}`,
    size:      info.size,
    sizeText:  fmtSize(info.size),
    mime:      info.mime,
    expire:    info.expire,
    expiresAt: info.expiresAt ? new Date(info.expiresAt).toISOString() : null,
    createdAt: new Date(info.createdAt).toISOString()
  })
})

// DELETE /file/:uid
app.delete('/file/:uid', (req, res) => {
  const info = store.get(req.params.uid)
  if (!info || info.ref)
    return res.status(404).json({ success: false, error: 'File tidak ditemukan.' })

  const fp = path.join(UPLOAD_DIR, info.filename)
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
  store.delete(info.uid)
  store.delete(`s:${info.sid}`)

  console.log(`[DELETE] ${info.filename}`)
  res.json({ success: true, message: `"${info.name}" dihapus.` })
})

// ─── Auto cleanup expired files setiap 1 jam ──────────────────────
setInterval(() => {
  let n = 0
  for (const [, val] of store.entries()) {
    if (val.ref) continue
    if (val.expiresAt && Date.now() > val.expiresAt) {
      const fp = path.join(UPLOAD_DIR, val.filename)
      if (fs.existsSync(fp)) fs.unlinkSync(fp)
      store.delete(val.uid)
      store.delete(`s:${val.sid}`)
      n++
    }
  }
  if (n > 0) console.log(`[CLEANUP] ${n} file expired dihapus`)
}, 3600000)

// ─── Error handler ────────────────────────────────────────────────
app.use((err, _, res, __) => {
  console.error('[ERROR]', err.message)
  if (err.code === 'LIMIT_FILE_SIZE')
    return res.status(413).json({ success: false, error: 'File terlalu besar. Maks 50MB.' })
  res.status(500).json({ success: false, error: err.message || 'Internal Server Error' })
})

app.use((_, res) =>
  res.status(404).json({ success: false, error: 'Route tidak ditemukan.' })
)

// ─── Start ────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║  🚀  Arsena API — Running!           ║
║  📡  http://localhost:${PORT}           ║
║  🌐  ${HOST}  ║
╚══════════════════════════════════════╝
  `)
})

module.exports = app
