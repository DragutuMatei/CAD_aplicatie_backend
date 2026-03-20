const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/auth'); // Importăm paza

// Login Admin (deja îl aveai)
router.post('/login', authController.login);

// NOU: Login Participanți
router.post('/participant-login', authController.participantLogin);

// NOU: Schimbare parolă (necesită token-ul primit la login)
router.post('/change-password', authMiddleware, authController.changeFirstPassword);

module.exports = router;