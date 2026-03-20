const crypto = require('crypto');
const { db } = require('../config/firebase');
const cloudinary = require('../config/cloudinary'); 
const streamifier = require('streamifier'); 
const io = require('../config/socket'); 

// 1. Funcție automată de deblocare a imprimantelor expirate
const unlockExpiredPrinters = async () => {
  const acum = new Date();
  const snapshot = await db.collection('printers')
    .where('status', '==', 'reserving')
    .where('reservedUntil', '<', acum)
    .get();

  if (snapshot.empty) return;

  const batch = db.batch();
  snapshot.forEach(doc => {
    batch.update(doc.ref, {
      status: 'free',
      reservationToken: null,
      reservedUntil: null,
      reservingTeam: null // Curățăm echipa care o blocase
    });
  });
  await batch.commit();
};

// 2. Echipa dă click pe "Rezervă" (Încep cele 5 minute)
exports.lockPrinter = async (req, res) => {
  try {
    await unlockExpiredPrinters();

    const teamId = req.user.teamId;

    // --- REGULA 1: Verificăm dacă echipa are deja un print activ ---
    const teamDoc = await db.collection('teams').doc(teamId).get();
    if (teamDoc.exists) {
      const status = teamDoc.data().status;
      if (status === 'pending_admin' || status === 'printing') {
        return res.status(400).json({ message: "Echipa ta are deja un fișier în așteptare sau la print!" });
      }
    }

    // --- REGULA 2: Verificăm dacă echipa ține altă imprimantă blocată ---
    const reservingSnapshot = await db.collection('printers')
      .where('status', '==', 'reserving')
      .where('reservingTeam', '==', teamId)
      .get();

    if (!reservingSnapshot.empty) {
      return res.status(400).json({ message: "Ai deja o rezervare în curs pentru altă imprimantă!" });
    }

    const printerRef = db.collection('printers').doc(req.params.id);
    const doc = await printerRef.get();

    if (!doc.exists) return res.status(404).json({ message: "Imprimanta nu există." });
    if (doc.data().status !== 'free') return res.status(400).json({ message: "Imprimanta nu este disponibilă." });

    const token = crypto.randomBytes(16).toString('hex');
    const expireTime = new Date(Date.now() + 5 * 60 * 1000); // 5 minute

    await printerRef.update({
      status: 'reserving',
      reservationToken: token,
      reservedUntil: expireTime,
      reservingTeam: teamId 
    });

    res.json({ message: "Imprimanta blocată pentru 5 minute.", reservationToken: token, expiresAt: expireTime });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
  io.getIO().emit('printersUpdated');
};

// Funcție de ajutor pentru upload (nou: păstrăm numele fișierului pentru extensie)
const uploadToCloudinary = (buffer, originalName) => {
  return new Promise((resolve, reject) => {
    const cld_upload_stream = cloudinary.uploader.upload_stream(
      { 
        resource_type: 'raw', 
        folder: 'stl_files',
        public_id: `${Date.now()}-${originalName}`, // Păstrăm numele întreg pentru extensie!
        use_filename: true
      }, 
      (error, result) => {
        if (result) resolve(result);
        else reject(error);
      }
    );
    streamifier.createReadStream(buffer).pipe(cld_upload_stream);
  });
};

// 3. Echipa trimite formularul completat
exports.submitReservation = async (req, res) => {
  try {
    const teamId = req.user.teamId; 
    const { reservationToken, printerId, wantsToBePresent, printDetails } = req.body;

    if (!req.files || req.files.length === 0) return res.status(400).json({ message: "Vă rugăm să încărcați fișierul 3D (.stl)." });
    if (!teamId) return res.status(403).json({ message: "Eroare: Nu ești asociat niciunei echipe!" });

    const printerRef = db.collection('printers').doc(printerId);
    const doc = await printerRef.get();
    if (!doc.exists) return res.status(404).json({ message: "Imprimanta nu există." });
    
    const printerData = doc.data();

    // Verificări de securitate (ca înainte)
    if (printerData.status !== 'reserving') return res.status(400).json({ message: "Imprimanta nu mai este în rezervare." });
    if (printerData.reservationToken !== reservationToken) return res.status(403).json({ message: "Token invalid." });
    if (new Date() > printerData.reservedUntil.toDate()) {
      await printerRef.update({ status: 'free', reservationToken: null, reservedUntil: null, reservingTeam: null });
      io.getIO().emit('printersUpdated'); // Anunțăm expirarea
      return res.status(400).json({ message: "Timpul a expirat." });
    }

    // --- MAGIA CLOUDINARY PENTRU FIȘIERE MULTIPLE ---
    console.log(`⏳ Încărcăm ${req.files.length} fișiere pe Cloudinary...`);
    
    const uploadPromises = req.files.map(file => uploadToCloudinary(file.buffer, file.originalname));
    const uploadResults = await Promise.all(uploadPromises);
    
    const fileUrls = uploadResults.map(res => res.secure_url);
    const fileNames = req.files.map(f => f.originalname);

    const isPresent = wantsToBePresent === 'true' || wantsToBePresent === true;

    // Actualizăm echipa cu noile URL-uri
    const teamRef = db.collection('teams').doc(teamId);
    await teamRef.update({
      fileUrls: fileUrls, // Salvăm array-ul de link-uri
      fileUrl: fileUrls[0], // Păstrăm și variabila veche pentru compatibilitate (primul fișier)
      fileNames: fileNames,
      printerId: printerId,
      wantsToBePresent: isPresent,
      printDetails: printDetails || "", // Salvăm observațiile
      status: 'pending_admin',
      updatedAt: new Date()
    });

    // Ocupăm imprimanta definitiv
    await printerRef.update({
      status: 'pending_admin',
      currentTeam: teamId,
      fileUrls: fileUrls,
      fileNames: fileNames,
      printDetails: printDetails || "", // Salvăm și aici pentru admin
      reservationToken: null,
      reservedUntil: null,
      reservingTeam: null
    });

    // --- MAGIA SOCKET.IO ---
    io.getIO().emit('printersUpdated'); // Anunțăm toate ecranele că s-a ocupat o imprimantă

    res.status(200).json({ message: "Rezervare finalizată!", teamId: teamId, fileUrls: fileUrls });

  } catch (error) {
    console.error("Eroare la submit:", error);
    res.status(500).json({ message: "Eroare la server", error: error.message });
  }
};

// 4. Afișarea tuturor imprimantelor (Public)
exports.getPublicPrinters = async (req, res) => {
  try {
    await unlockExpiredPrinters();

    const snapshot = await db.collection('printers').get();
    const printers = [];
    
    for (const doc of snapshot.docs) {
      let printer = { id: doc.id, ...doc.data() };
      
      if (printer.currentTeam) {
        const teamDoc = await db.collection('teams').doc(printer.currentTeam).get();
        if (teamDoc.exists) {
          const dateEchipa = teamDoc.data();
          printer.teamDetails = { 
            id: teamDoc.id, 
            teamName: dateEchipa.name || dateEchipa.teamName || teamDoc.id, 
            ...dateEchipa 
          };
        }
      }
      printers.push(printer);
    }

    res.json(printers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 5. Informații despre utilizatorul curent
exports.getMyInfo = async (req, res) => {
  try {
    const userId = req.user.userId;
    const teamId = req.user.teamId;

    const userDoc = await db.collection('users').doc(userId).get();
    const teamDoc = await db.collection('teams').doc(teamId).get();

    if (!userDoc.exists) return res.status(404).json({ message: "Utilizator negăsit." });

    res.json({
      username: userDoc.data().username,
      teamName: teamDoc.exists ? (teamDoc.data().name || teamDoc.data().teamName || "Echipă fără nume") : "Nicio echipă",
      status: teamDoc.exists ? teamDoc.data().status : 'idle',
      rejectionReason: teamDoc.exists ? teamDoc.data().rejectionReason : null,
      timeExtensionReason: teamDoc.exists ? teamDoc.data().timeExtensionReason : null
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.resetTeamStatus = async (req, res) => {
  try {
    const teamId = req.user.teamId;
    await db.collection('teams').doc(teamId).update({
      status: 'idle',
      rejectionReason: null
    });
    res.json({ message: "Status resetat!" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.clearTimeReason = async (req, res) => {
  try {
    const teamId = req.user.teamId;
    await db.collection('teams').doc(teamId).update({
      timeExtensionReason: null
    });
    res.json({ message: "Motiv extindere șters!" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.cancelReservation = async (req, res) => {
  try {
    const { printerId } = req.body;
    const teamId = req.user.teamId;

    const printerRef = db.collection('printers').doc(printerId);
    const doc = await printerRef.get();

    if (!doc.exists) {
      return res.status(404).json({ message: "Imprimanta nu există." });
    }

    const data = doc.data();

    // Verificăm dacă imprimanta este în modul de rezervare și dacă aparține acestei echipe
    if (data.status === 'reserving' && data.reservingTeam === teamId) {
      await printerRef.update({
        status: 'free',
        reservingTeam: null,
        reservedUntil: null,
        reservationToken: null
      });

      // Anunțăm toate ecranele să o facă verde din nou
      io.getIO().emit('printersUpdated');
      
      
      return res.status(200).json({ message: "Rezervare anulată cu succes." });
    }

    return res.status(400).json({ message: "Nu poți anula această rezervare." });

  } catch (error) {
    console.error("Eroare la anulare rezervare:", error);
    res.status(500).json({ message: "Eroare la server." });
  }
};