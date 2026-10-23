const router = require('express').Router();
const { register, login, getProfile, getOfficers } = require('../controllers/authController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.post('/register', verifyToken, requireRole('admin'), register);
router.post('/login', login);
router.get('/profile', verifyToken, getProfile);
router.get('/officers', verifyToken, getOfficers);

module.exports = router;
