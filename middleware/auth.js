const jwt = require('jsonwebtoken');
const { db } = require('../config/firebase'); // calea ta către baza de date

module.exports = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    console.log("❌ Eroare (auth.js): Lipsă token in header.");
    return res.status(401).json({ message: "Nu ești autorizat. Lipsă token." });
  }

  try {
    // 1. Decriptăm token-ul
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 2. Extragem ID-ul corect (participanții au _id, alte conturi poate au userId)
    const extrageId = decoded._id || decoded.userId;

    if (!extrageId) {
      console.log("❌ Eroare (auth.js): Token invalid! Lipsă ID în pachet.");
      return res.status(401).json({ message: "Token invalid: Lipsă ID." });
    }

    let numeColectie = 'admins';
    if (decoded.role === 'participant' || decoded.role === 'user') {
      numeColectie = 'users';
    }

    // 3. Căutăm utilizatorul în baza de date
    const userRef = db.collection(numeColectie).doc(extrageId);
    const doc = await userRef.get();

    if (!doc.exists) {
      console.log(`❌ Eroare (auth.js): Utilizatorul cu ID-ul ${extrageId} nu există in colecția ${numeColectie}.`);
      return res.status(401).json({ message: "Utilizatorul nu mai există." });
    }

    const userData = doc.data();

    // 4. REGULA "SINGLE DEVICE" (Aici se dă Kick-ul real)
    if (userData.activeToken !== token) {
      console.log(`❌ Eroare (auth.js): Sesiune expirata (SINGLE DEVICE mismatch).\nDB: ${userData.activeToken}\nREQ: ${token}`);
      return res.status(401).json({ 
        message: "Sesiune expirată! Te-ai conectat de pe alt dispozitiv.",
        code: "SESSION_KICKED"
      });
    }

    // 5. Atașăm datele la request ca să le folosim la rezervări
    req.user = {
      userId: doc.id,
      teamId: userData.teamId || decoded.teamId,
      role: userData.role || decoded.role
    };

    next(); // Treci mai departe, totul e perfect!

  } catch (error) {
    console.error("❌ Eroare la Paznic (Middleware):", error);
    return res.status(401).json({ message: "Token invalid sau expirat." });
  }
};