const multer = require('multer');

// Folosim memoria RAM în loc de disk
const storage = multer.memoryStorage();

const upload = multer({
  storage: storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // Limită de 20MB
});

module.exports = upload;