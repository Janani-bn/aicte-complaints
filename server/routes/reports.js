const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const {
  bureauReport, regionReport, institutionReport, ageingReport, overlapReport, statusReport,
} = require('../controllers/reportsController');

router.get('/bureau', verifyToken, bureauReport);
router.get('/region', verifyToken, regionReport);
router.get('/institution', verifyToken, institutionReport);
router.get('/ageing', verifyToken, ageingReport);
router.get('/overlap', verifyToken, overlapReport);
router.get('/status', verifyToken, statusReport);

module.exports = router;
