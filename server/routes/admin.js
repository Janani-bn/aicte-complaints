const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { getDashboardStats } = require('../controllers/adminController');

router.get('/dashboard', verifyToken, getDashboardStats);

module.exports = router;
