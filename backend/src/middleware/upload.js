const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const UPLOAD_ROOT = path.resolve(env.UPLOAD_DIR);
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

// Allow-list of extension → mime types. Anything else (executables, html, svg) is rejected.
const ALLOWED = {
  '.png': ['image/png'], '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'], '.gif': ['image/gif'], '.webp': ['image/webp'],
  '.pdf': ['application/pdf'], '.txt': ['text/plain'], '.csv': ['text/csv', 'application/vnd.ms-excel', 'text/plain'], '.md': ['text/markdown', 'text/plain', 'application/octet-stream'],
  '.doc': ['application/msword'], '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'], '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ppt': ['application/vnd.ms-powerpoint'], '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
};

// Magic-number checks for types where the browser-supplied mime is easy to forge
const SIGNATURES = {
  '.png': [0x89, 0x50, 0x4e, 0x47], '.jpg': [0xff, 0xd8, 0xff], '.jpeg': [0xff, 0xd8, 0xff], '.gif': [0x47, 0x49, 0x46],
  '.pdf': [0x25, 0x50, 0x44, 0x46], '.zip': [0x50, 0x4b], '.docx': [0x50, 0x4b], '.xlsx': [0x50, 0x4b], '.pptx': [0x50, 0x4b],
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_ROOT),
  filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[ext] || !ALLOWED[ext].includes(file.mimetype)) {
      return cb(AppError.badRequest(`File type not allowed (${ext || 'unknown'})`, 'UPLOAD_TYPE'));
    }
    cb(null, true);
  },
});

const verifySignature = (filePath, originalName) => {
  const sig = SIGNATURES[path.extname(originalName).toLowerCase()];
  if (!sig) return true;
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(sig.length);
  fs.readSync(fd, buf, 0, sig.length, 0);
  fs.closeSync(fd);
  return sig.every((b, i) => buf[i] === b);
};

const resolveStoragePath = (key) => {
  const p = path.resolve(UPLOAD_ROOT, key);
  if (!p.startsWith(UPLOAD_ROOT + path.sep)) throw AppError.badRequest('Invalid file key');
  return p;
};

module.exports = { upload, verifySignature, resolveStoragePath, UPLOAD_ROOT };
