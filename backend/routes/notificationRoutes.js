const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { listNotifications, markRead, markAllRead, deleteNotification, clearAllNotifications } = require('../controllers/notificationController');

router.use(authenticate);

router.get('/', listNotifications);
router.patch('/:id/read', markRead);
router.patch('/read-all', markAllRead);
router.delete('/:id', deleteNotification);
router.delete('/', clearAllNotifications);

module.exports = router;
