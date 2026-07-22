const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const MAX_SIZE = (Number(process.env.MAX_FILE_SIZE_MB) || 25) * 1024 * 1024;

// Maps a multer fieldname (from the HTML form / FormData) to the uploads/ subfolder.
// This lets a single multer instance handle multi-field forms (RC + Policy + DL + Photos...)
// while still organizing files sensibly on disk.
const FIELD_TO_FOLDER = {
  rc: 'rc',
  previousPolicy: 'policy',
  policy: 'policy',
  dl: 'dl',
  photos: 'photos',
  videos: 'videos',
  quotationPdf: 'quotations',
  attachment: 'notices',
  chatFile: 'chat',
  otherDocuments: 'other'
};

function resolveFolder(fieldname) {
  return FIELD_TO_FOLDER[fieldname] || 'other';
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', resolveFolder(file.fieldname));
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(12).toString('hex');
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}_${unique}${ext}`);
  }
});

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME.has(file.mimetype)) {
    return cb(new Error(`File type not allowed: ${file.mimetype}`), false);
  }
  cb(null, true);
}

// Single shared multer instance - fieldname determines the destination subfolder.
const uploader = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

module.exports = { uploader, FIELD_TO_FOLDER };
