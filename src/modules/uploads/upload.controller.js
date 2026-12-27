const { asyncHandler, sendCreated, badRequest } = require('../../utils');

const formatFile = (req, file) => ({
  filename: file.filename,
  originalName: file.originalname,
  mimeType: file.mimetype,
  sizeBytes: file.size,
  url: `${req.protocol}://${req.get('host')}/uploads/${file.filename}`,
});

const uploadSingle = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw badRequest('No file uploaded. Send multipart/form-data with field name "file"');
  }
  return sendCreated(res, formatFile(req, req.file), 'File uploaded successfully');
});

const uploadMultiple = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw badRequest('No files uploaded. Send multipart/form-data with field name "files"');
  }
  const uploaded = req.files.map((file) => formatFile(req, file));
  return sendCreated(res, { count: uploaded.length, files: uploaded }, 'Files uploaded successfully');
});

module.exports = {
  uploadSingle,
  uploadMultiple,
};
