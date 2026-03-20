const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');

router.post('/create-printer', adminController.createPrinter);
router.get('/printers', adminController.getPrinters);
router.post('/assign', adminController.assignPrinter);
router.post('/log/:printerId', adminController.addLog);
router.put('/complete/:id', adminController.completePrint);
router.put('/update-time/:printerId', adminController.updatePrintTime);
router.get('/download/:teamId', adminController.downloadFile);
router.post('/create-team', adminController.createTeamAndUsers);
router.post('/printers/:printerId/log', adminController.toggleMaintenance);
router.post('/reject/:printerId', adminController.rejectPrint);

module.exports = router;