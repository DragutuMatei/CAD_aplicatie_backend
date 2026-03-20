const path = require('path');
const { db } = require('../config/firebase');
const io = require('../config/socket'); // 1. IMPORTĂM SOCKET.IO

exports.createPrinter = async (req, res) => {
  try {
    const newPrinter = {
      name: req.body.name,
      status: 'free',
      reservedUntil: null,
      reservationToken: null,
      currentTeam: null,
      logs: []
    };
    const docRef = await db.collection('printers').add(newPrinter);
    
    io.getIO().emit('printersUpdated'); // Anunțăm frontend-ul că a apărut o imprimantă nouă

    res.json({ id: docRef.id, ...newPrinter });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getPrinters = async (req, res) => {
  try {
    const snapshot = await db.collection('printers').get();
    const printers = [];

    for (const doc of snapshot.docs) {
      let printer = { id: doc.id, ...doc.data() };
      
      if (printer.currentTeam) {
        const teamDoc = await db.collection('teams').doc(printer.currentTeam).get();
        if (teamDoc.exists) {
          printer.teamDetails = { id: teamDoc.id, ...teamDoc.data() };
        }
      }
      printers.push(printer);
    }
    res.json(printers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.assignPrinter = async (req, res) => {
  try {
    const { printerId, durationInMinutes } = req.body;
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + durationInMinutes * 60000);

    const printerRef = db.collection('printers').doc(printerId);
    const printerDoc = await printerRef.get();
    
    if (!printerDoc.exists) return res.status(404).json({ message: "Imprimanta nu a fost găsită." });

    await printerRef.update({
      startTime: startTime,
      estimatedEndTime: endTime,
      status: 'occupied',
      logs: [...(printerDoc.data().logs || []), { message: "Print started by Admin", timestamp: startTime }]
    });

    const teamId = printerDoc.data().currentTeam;
    if (teamId) {
      await db.collection('teams').doc(teamId).update({ status: 'printing' });
    }
    
    io.getIO().emit('printersUpdated'); // Anunțăm ecranele că a început printarea
    res.json({ message: "Print started!" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.completePrint = async (req, res) => {
  try {
    const printerId = req.params.id;
    const printerRef = db.collection('printers').doc(printerId);
    const printerDoc = await printerRef.get();
    
    if (!printerDoc.exists) return res.status(404).json({ message: "Imprimanta nu a fost găsită." });

    const teamId = printerDoc.data().currentTeam;
    if (teamId) {
      await db.collection('teams').doc(teamId).update({ status: 'done' });
    }

    await printerRef.update({
      status: 'free',
      currentTeam: null,
      startTime: null,
      estimatedEndTime: null,
      printDetails: null,
      fileUrl: null,
      fileUrls: [],
      fileNames: [],
      logs: [...(printerDoc.data().logs || []), { message: "Print finalizat.", timestamp: new Date() }]
    });

    // 2. MAGIA: Anunțăm toți participanții că s-a eliberat imprimanta!
    io.getIO().emit('printersUpdated'); 

    res.json({ message: "Imprimanta a fost eliberată!" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updatePrintTime = async (req, res) => {
  try {
    const { printerId } = req.params;
    const { durationInMinutes, reason } = req.body;
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + durationInMinutes * 60000);

    const printerRef = db.collection('printers').doc(printerId);
    const printerDoc = await printerRef.get();
    
    if (!printerDoc.exists) return res.status(404).json({ message: "Imprimanta nu a fost găsită." });

    if (reason && printerDoc.data().currentTeam) {
      await db.collection('teams').doc(printerDoc.data().currentTeam).update({
        timeExtensionReason: reason
      });
    }

    const logMessage = reason 
      ? `Timp resetat la ${durationInMinutes} min. Motiv: ${reason}`
      : `Timp resetat și actualizat la ${durationInMinutes} min de Admin.`;

    await printerRef.update({
      startTime: startTime,
      estimatedEndTime: endTime,
      logs: [...(printerDoc.data().logs || []), { message: logMessage, timestamp: startTime }]
    });

    io.getIO().emit('printersUpdated'); 
    res.json({ message: "Timp actualizat cu succes!" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.rejectPrint = async (req, res) => {
  try {
    const { printerId } = req.params;
    const { reason } = req.body;

    const printerRef = db.collection('printers').doc(printerId);
    const printerDoc = await printerRef.get();
    
    if (!printerDoc.exists) return res.status(404).json({ message: "Imprimanta nu a fost găsită." });

    const teamId = printerDoc.data().currentTeam;
    if (teamId) {
      await db.collection('teams').doc(teamId).update({ 
        status: 'rejected',
        rejectionReason: reason || "Nu s-a specificat un motiv."
      });
    }

    await printerRef.update({
      status: 'free',
      currentTeam: null,
      fileUrls: null,
      fileUrl: null,
      fileNames: null,
      printDetails: null,
      logs: [...(printerDoc.data().logs || []), { message: `Print respins de Admin: ${reason}`, timestamp: new Date() }]
    });

    io.getIO().emit('printersUpdated'); 
    res.json({ message: "Print respins!" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.addLog = async (req, res) => {
  try {
    const { message, status } = req.body;
    const printerRef = db.collection('printers').doc(req.params.printerId);
    const doc = await printerRef.get();
    
    if (!doc.exists) return res.status(404).json({ message: "Imprimanta nu a fost găsită." });

    const updateData = {
      logs: [...(doc.data().logs || []), { message: message, timestamp: new Date() }]
    };

    if (status) updateData.status = status;

    await printerRef.update(updateData);
    
    if (status) io.getIO().emit('printersUpdated'); // Dacă adminul pune manual imprimanta pe mentenanță, anunțăm frontend-ul

    res.json({ message: "Log adăugat cu succes." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.downloadFile = async (req, res) => {
  try {
    const teamDoc = await db.collection('teams').doc(req.params.teamId).get();
    
    if (!teamDoc.exists || !teamDoc.data().fileUrl) {
      return res.status(404).json({ message: "Fișierul nu a fost găsit." });
    }

    // 3. NOU: Redirectăm adminul către link-ul public din Cloudinary!
    // Când adminul apasă "Download" în panou, i se va deschide fișierul din cloud.
    res.redirect(teamDoc.data().fileUrl);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createTeamAndUsers = async (req, res) => {
  const bcrypt = require('bcryptjs'); // Îl importăm aici local pentru funcția asta
  try {
    const { teamName, usernames, defaultPassword } = req.body;
    
    const teamRef = await db.collection('teams').add({
      name: teamName,
      status: 'idle', 
      createdAt: new Date()
    });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(defaultPassword, salt);

    const batch = db.batch();
    
    for (const username of usernames) {
      const existingUser = await db.collection('users').where('username', '==', username).get();
      if (!existingUser.empty) {
        return res.status(400).json({ message: `Username-ul ${username} este deja luat!` });
      }

      const userRef = db.collection('users').doc();
      batch.set(userRef, {
        username: username,
        password: hashedPassword,
        teamId: teamRef.id,
        isFirstLogin: true, 
        role: 'participant'
      });
    }

    await batch.commit();

    res.status(201).json({ 
      message: "Echipa și conturile au fost create!", 
      teamId: teamRef.id 
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.toggleMaintenance = async (req, res) => {
  try {
    const { printerId } = req.params; // Luăm ID-ul din adresa URL (ex: /printers/123/log)
    const { status, message } = req.body; // 'maintenance' sau 'free'

    // Ne asigurăm că primim statusurile corecte
    if (!['maintenance', 'free'].includes(status)) {
      return res.status(400).json({ message: "Status invalid!" });
    }

    const printerRef = db.collection('printers').doc(printerId);
    const doc = await printerRef.get();

    if (!doc.exists) {
      return res.status(404).json({ message: "Imprimanta nu a fost găsită în baza de date." });
    }

    // Pregătim datele pentru actualizare
    let updateData = {
      status: status,
      updatedAt: new Date()
    };

    // Dacă se strică, ștergem rezervările și printurile curente de pe ea
    if (status === 'maintenance') {
      const currentTeamId = doc.data().currentTeam;
      if (currentTeamId) {
        // Resetăm echipa care avea ceva pe ea
        await db.collection('teams').doc(currentTeamId).update({ status: 'idle' });
      }

      updateData.currentTeam = null;
      updateData.fileUrl = null;
      updateData.estimatedEndTime = null;
      updateData.reservationToken = null;
      updateData.reservedUntil = null;
    }

    // Executăm modificarea în Firebase
    await printerRef.update(updateData);

    // Opțional: dacă vrei să salvezi și log-ul de mentenanță (mesajul), o poți face aici într-o colecție "logs"

    // ANUNȚĂM TOATĂ LUMEA PRIN SOCKETS! 🚀
    io.getIO().emit('printersUpdated');

    return res.status(200).json({ message: `Imprimanta a fost trecută în starea: ${status}` });

  } catch (error) {
    console.error("Eroare la schimbarea stării de mentenanță:", error);
    return res.status(500).json({ message: "Eroare la server." });
  }
};