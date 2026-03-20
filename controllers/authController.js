const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/firebase');



exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Căutăm adminul în Firebase
    const adminsRef = db.collection('admins');
    const snapshot = await adminsRef.where('username', '==', username).get();

    console.log("DA MA DA BABY")

    if (snapshot.empty) return res.status(400).json({ message: "User inexistent." });

    let adminData;
    let adminId;
    snapshot.forEach(doc => {
      adminData = doc.data();
      adminId = doc.id;
    });

    // Verificăm parola
    const validPass = await bcrypt.compare(password, adminData.password);
    if (!validPass) return res.status(400).json({ message: "Parolă greșită." });

    // Generăm Token-ul
    const token = jwt.sign({ _id: adminId }, process.env.JWT_SECRET, { expiresIn: '12h' });

    await db.collection('admins').doc(adminId).update({
      activeToken: token
    });


    res.json({ token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


exports.participantLogin = async (req, res) => {
  try {
    const { username, password } = req.body;

    const snapshot = await db.collection('users').where('username', '==', username).get();
    if (snapshot.empty) return res.status(400).json({ message: "Username incorect." });

    console.log("PULAAAA@");

    let user;
    let userId; // Aici salvăm corect ID-ul!
    snapshot.forEach(doc => {
      user = doc.data();
      userId = doc.id;
    });

    const validPass = await bcrypt.compare(password, user.password);
    if (!validPass) return res.status(400).json({ message: "Parolă greșită." });

    console.log("--- TESTARE LOGIN ---");
    console.log("1. Parolă corectă. Generăm token-ul...");
    
    // Generăm token-ul cu rolul și echipa din care face parte
    // Asigurăm forțat rolul de "participant" în caz că lipsește din baza de date
    const token = jwt.sign(
      { _id: userId, role: user.role || 'participant', teamId: user.teamId }, 
      process.env.JWT_SECRET, 
      { expiresIn: '12h' }
    );

    console.log("2. Token generat cu succes! Încercăm să salvăm pentru user ID:", userId);

    // --- MAGIA SINGLE DEVICE ---
    await db.collection('users').doc(userId).update({
      activeToken: token
    });
    console.log("3. ✅ SUCCES MAXIM: Firebase a fost actualizat!");
    // ---------------------------

    // Dacă e prima logare, frontend-ul va ști să-i afișeze ecranul de "Schimbă Parola"
    if (user.isFirstLogin) {
      return res.json({ 
        message: "Te rugăm să îți schimbi parola inițială.", 
        requirePasswordChange: true,
        token: token 
      });
    }

    console.log("4. Trimitem răspunsul către React...");

    // Dacă a mai intrat, trece direct la imprimante
    res.status(200).json({ 
      token, 
      userId: userId, // Folosim variabila corectă aici
      teamId: user.teamId,
      username: user.username,
      requirePasswordChange: false
    });

  } catch (err) { // Acum prindem 'err'
    console.log("❌ Eroare prinsă în catch:", err); // Acum afișăm 'err' corect!
    res.status(500).json({ error: err.message });
  }
};

exports.changeFirstPassword = async (req, res) => {
  try {
    // Luăm id-ul userului din token-ul trimis de middleware
    const userId = req.user.userId; 
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: "Parola trebuie să aibă minim 6 caractere." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await db.collection('users').doc(userId).update({
      password: hashedPassword,
      isFirstLogin: false // Gata, a schimbat-o!
    });

    res.json({ message: "Parola a fost schimbată cu succes! Acum poți folosi platforma." });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};