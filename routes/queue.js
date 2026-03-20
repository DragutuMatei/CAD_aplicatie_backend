const express = require('express');
const router = express.Router();
const queueController = require('../controllers/queueController');
const authMiddleware = require('../middleware/auth'); // Importăm middleware-ul de autentificare
const upload = require('../middleware/multerConfig');
const adminMiddleware = require('../middleware/auth'); // Refolosim middleware-ul de auth care pune userul în req

// 1. Oricine poate vedea lista de imprimante (public)
router.get('/printers', queueController.getPublicPrinters);

// 1.5. Informații despre utilizatorul logat (pentru Dashboard)
router.get('/me', authMiddleware, queueController.getMyInfo);

// 2. DOAR cei logați pot da "Lock"
router.post('/lock/:id', authMiddleware, queueController.lockPrinter);

// 3. DOAR cei logați pot trimite formularul
router.post('/submit', authMiddleware, (req, res, next) => {
  upload.array('files', 10)(req, res, (err) => { // Acceptăm maxim 10 fișiere
    if (err) {
      if (err.message === 'INVALID_TYPE') {
        return res.status(400).json({ message: "Tip de fișier neacceptat! Sunt permise doar fișiere 3D, imagini și text." });
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: "Unul dintre fișiere este prea mare! Limita este 50MB." });
      }
      return res.status(400).json({ message: "Eroare la procesarea fișierelor." });
    }
    // Dacă totul e ok, trecem mai departe la funcția ta din controller
    next();
  });
}, queueController.submitReservation);

router.post('/cancel', authMiddleware, queueController.cancelReservation);
router.post('/reset-status', authMiddleware, queueController.resetTeamStatus);
router.post('/clear-time-reason', authMiddleware, queueController.clearTimeReason);

module.exports = router;