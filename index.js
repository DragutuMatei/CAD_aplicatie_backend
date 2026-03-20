const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');

dotenv.config();


const http = require('http'); // NOU
const app = express();
const PORT = process.env.PORT || 3001;

require('./config/firebase');



app.use(cors());
app.use(express.json());

const queueRoutes = require('./routes/queue');
const adminRoutes = require('./routes/admin');
const authRoutes = require('./routes/auth');
const authMiddleware = require('./middleware/auth');

app.use('/api/queue', queueRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', authMiddleware, adminRoutes);

// --- CONFIGURARE SOCKET.IO ---
const server = http.createServer(app);
const socketIo = require('./config/socket');
const io = socketIo.init(server);



const { db } = require('./config/firebase'); // Asigură-te că ai calea corectă către db

// --- ROBOTUL DE CURĂȚENIE AUTOMATĂ ---
// Funcția asta va rula singură la fiecare 30 de secunde (30000 milisecunde)
setInterval(async () => {
  try {
    const now = new Date();
    const printersRef = db.collection('printers');
    
    // 1. Căutăm DOAR imprimantele care sunt blocate în statusul 'reserving'
    const snapshot = await printersRef.where('status', '==', 'reserving').get();

    if (snapshot.empty) return; // Dacă nu e niciuna în rezervare, robotul se culcă la loc

    let hasCleanedSomething = false;

    // 2. Trecem prin fiecare imprimantă găsită
    const batch = db.batch(); // Folosim un 'batch' ca să facem toate modificările deodată (e mai rapid)

    snapshot.forEach((doc) => {
      const data = doc.data();
      
      // Verificăm dacă timpul ei a expirat (comparăm data din Firebase cu data de ACUM)
      if (data.reservedUntil && data.reservedUntil.toDate() < now) {
        console.log(`🧹 Robotul a deblocat imprimanta expirată: ${doc.id}`);
        
        const docRef = printersRef.doc(doc.id);
        batch.update(docRef, {
          status: 'free',
          reservingTeam: null,
          reservedUntil: null,
          reservationToken: null
        });
        
        hasCleanedSomething = true;
      }
    });

    // 3. Dacă am găsit și curățat cel puțin o imprimantă, salvăm în DB și anunțăm React-ul
    if (hasCleanedSomething) {
      await batch.commit(); // Executăm toate modificările în baza de date
      io.emit('printersUpdated'); // Suflăm în fluier să se actualizeze ecranele tuturor!
    }

  } catch (error) {
    console.error(" Eroare la robotul de curățenie:", error);
  }
}, 30000); // 30.000 ms = 30 de secunde



io.on('connection', (socket) => {
  console.log('🔌 Un client s-a conectat:', socket.id);
});

server.listen(PORT, () => {
  console.log(`🚀 Serverul rulează pe portul ${PORT}`);
});