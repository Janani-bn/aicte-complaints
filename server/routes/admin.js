const router = require('express').Router();
const { verifyToken, requireRole } = require('../middleware/auth');
const { getDashboardStats, getUsers, updateUser, toggleUserActive, resetUserPassword } = require('../controllers/adminController');

router.get('/dashboard', verifyToken, getDashboardStats);
router.get('/users', verifyToken, requireRole('admin'), getUsers);
router.patch('/users/:id', verifyToken, requireRole('admin'), updateUser);
router.patch('/users/:id/toggle-active', verifyToken, requireRole('admin'), toggleUserActive);
router.patch('/users/:id/reset-password', verifyToken, requireRole('admin'), resetUserPassword);

module.exports = router;
