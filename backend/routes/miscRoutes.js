const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listActivityLogs, listInsuranceCompanies, addInsuranceCompany, globalSearch
} = require('../controllers/miscController');

router.get('/activity-logs', authenticate, authorize('admin'), listActivityLogs);
router.get('/insurance-companies', authenticate, listInsuranceCompanies);
router.post('/insurance-companies', authenticate, authorize('admin'), addInsuranceCompany);
router.get('/search', authenticate, globalSearch);

module.exports = router;
