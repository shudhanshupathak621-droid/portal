const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { uploader } = require('../middleware/upload');
const {
  listConversations, createConversation, getMessages,
  searchMessages, viewChatFile, listChatUsers
} = require('../controllers/chatController');

router.use(authenticate);

router.get('/users', listChatUsers);
router.get('/conversations', listConversations);
router.post('/conversations', createConversation);
router.get('/conversations/:id/messages', getMessages);
router.get('/search', searchMessages);
router.get('/files/:messageId/view', viewChatFile);

// Note: sending a message with a file attachment goes through Socket.IO (see socket/index.js)
// for real-time delivery; this REST upload endpoint supports file-only uploads if needed.
router.post('/upload', uploader.single('chatFile'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
  res.status(201).json({
    success: true,
    fileName: req.file.originalname,
    filePath: req.file.filename,
    fileType: req.file.mimetype
  });
});

module.exports = router;
