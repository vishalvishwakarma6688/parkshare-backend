const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { env } = require('../config/env');
const { generateUuid } = require('../utils/crypto');
const { badRequest } = require('../utils/apiError');

const uploadDirectory = path.resolve(process.cwd(), env.UPLOAD_DIR);

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDirectory),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${generateUuid()}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(badRequest('Only JPEG, PNG, WebP images and PDF files are allowed', null, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.UPLOAD_MAX_SIZE_MB * 1024 * 1024,
  },
});

module.exports = {
  upload,
  uploadDirectory,
};
