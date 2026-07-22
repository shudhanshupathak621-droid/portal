const express = require('express');
const router = express.Router();
const { login, logout, changePassword, getProfile } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

router.post('/login', login);
router.post('/logout', authenticate, logout);
router.post('/change-password', authenticate, changePassword);
router.get('/me', authenticate, getProfile);

module.exports = router;
