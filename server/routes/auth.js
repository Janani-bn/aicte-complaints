const router = require('express').Router();
const { register, login, getProfile, getOfficers } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/profile', verifyToken, getProfile);
router.get('/officers', verifyToken, getOfficers);

module.exports = router;
