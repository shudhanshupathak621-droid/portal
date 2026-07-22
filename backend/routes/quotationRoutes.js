const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploader } = require('../middleware/upload');
const {
  createQuotation, listQuotations, getQuotation, updateQuotation,
  uploadQuotationFile, viewQuotationFile
} = require('../controllers/quotationController');

router.use(authenticate);

router.get('/', authorize('sales', 'operations', 'admin'), listQuotations);
router.post('/', authorize('sales'),
  uploader.fields([{ name: 'rc', maxCount: 3 }, { name: 'previousPolicy', maxCount: 3 }]),
  createQuotation);
router.get('/:id', authorize('sales', 'operations', 'admin'), getQuotation);
router.put('/:id', authorize('operations', 'admin'), updateQuotation);
router.post('/:id/files', authorize('operations', 'admin'),
  uploader.single('quotationPdf'), uploadQuotationFile);
router.get('/files/:fileId/view', authorize('sales', 'operations', 'admin'), viewQuotationFile);

module.exports = router;
