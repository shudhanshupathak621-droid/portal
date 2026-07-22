const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { getSummary, getPerformanceReport } = require('../controllers/dashboardController');

router.use(authenticate, authorize('admin'));

router.get('/summary', getSummary);
router.get('/performance', getPerformanceReport);

module.exports = router;
