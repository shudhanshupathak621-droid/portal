const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploader } = require('../middleware/upload');
const { createClaim, listClaims, getClaim, updateClaim, viewClaimFile } = require('../controllers/claimController');

router.use(authenticate);

router.get('/', authorize('sales', 'claim', 'admin'), listClaims);
router.post('/', authorize('sales'),
  uploader.fields([
    { name: 'rc', maxCount: 2 }, { name: 'policy', maxCount: 2 }, { name: 'dl', maxCount: 2 },
    { name: 'photos', maxCount: 10 }, { name: 'videos', maxCount: 5 }, { name: 'otherDocuments', maxCount: 5 }
  ]),
  createClaim);
router.get('/:id', authorize('sales', 'claim', 'admin'), getClaim);
router.put('/:id', authorize('claim', 'admin'), updateClaim);
router.get('/files/:fileId/view', authorize('sales', 'claim', 'admin'), viewClaimFile);

module.exports = router;
