const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploader } = require('../middleware/upload');
const {
  createNotice, listNotices, updateNotice, deleteNotice, markNoticeRead, viewNoticeAttachment
} = require('../controllers/noticeController');

router.use(authenticate);

router.get('/', listNotices);
router.post('/', authorize('admin'), uploader.single('attachment'), createNotice);
router.put('/:id', authorize('admin'), uploader.single('attachment'), updateNotice);
router.delete('/:id', authorize('admin'), deleteNotice);
router.post('/:id/read', markNoticeRead);
router.get('/:id/attachment', viewNoticeAttachment);

module.exports = router;
