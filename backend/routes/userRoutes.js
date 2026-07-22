const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listUsers, createUser, updateUser, deleteUser, setActiveStatus, resetPassword
} = require('../controllers/userController');

router.use(authenticate, authorize('admin'));

router.get('/', listUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);
router.patch('/:id/status', setActiveStatus);
router.post('/:id/reset-password', resetPassword);

module.exports = router;
