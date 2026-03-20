const multer = require('multer');

// Folosim memoria (RAM) pentru că trimitem fișierul direct la Cloudinary, nu îl salvăm pe disc
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Verificăm dacă numele fișierului are o extensie permisă
  const allowedExtensions = ['.stl'];
  const isAllowed = allowedExtensions.some(ext => file.originalname.toLowerCase().endsWith(ext));
  
  if (isAllowed) {
    cb(null, true); // E ok, dă-i drumul!
  } else {
    cb(new Error('INVALID_TYPE'), false); // Nu e ok, blochează-l!
  }
};

// Asamblăm totul
const upload = multer({ 
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024 // Limită de 50 MB (ca să nu-ți pice serverul dacă urcă cineva un fișier gigant)
  }
});

module.exports = upload;