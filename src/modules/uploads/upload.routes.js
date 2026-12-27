const express = require('express');
const { authenticate, upload } = require('../../middlewares');
const uploadController = require('./upload.controller');

const router = express.Router();

router.use(authenticate);

router.post('/single', upload.single('file'), uploadController.uploadSingle);
router.post('/multiple', upload.array('files', 10), uploadController.uploadMultiple);

module.exports = router;
