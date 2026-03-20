const bcrypt = require('bcrypt');
const { db } = require('./config/firebase'); // <-- Asigură-te că aceasta e calea corectă spre baza ta de date!

const generareEchipe = async () => {
  const saltRounds = 10; // Pentru criptarea parolei

  // Definim cele 2 echipe și membrii lor
  const utilizatori = [
    // --- ECHIPA ALPHA (2 conturi) ---
    { username: 'alpha_1', parolaClara: 'parola123', teamId: 'echipa_alpha' },
    { username: 'alpha_2', parolaClara: 'parola123', teamId: 'echipa_alpha' },

    // --- ECHIPA BETA (3 conturi) ---
    { username: 'beta_1', parolaClara: 'parola123', teamId: 'echipa_beta' },
    { username: 'beta_2', parolaClara: 'parola123', teamId: 'echipa_beta' },
    { username: 'beta_3', parolaClara: 'parola123', teamId: 'echipa_beta' }
  ];

  try {
    console.log('⏳ Începem adăugarea utilizatorilor în Firebase...');
    const batch = db.batch(); // Folosim un "batch" ca să le trimitem pe toate odată
    const usersRef = db.collection('users');

    for (const user of utilizatori) {
      // 1. Criptăm parola (ca să funcționeze bcrypt.compare la Login)
      const hashedPassword = await bcrypt.hash(user.parolaClara, saltRounds);

      // 2. Creăm un document nou
      const newUserRef = usersRef.doc(); 
      batch.set(newUserRef, {
        username: user.username,
        password: hashedPassword, // Salvăm varianta securizată!
        teamId: user.teamId,
        role: 'participant', // Opțional: dacă vrei să îi deosebești de admin
        activeToken: null,   // Pregătit pentru sistemul "Single Device" pe care l-am făcut
        createdAt: new Date()
      });
    }

    // 3. Executăm salvarea în baza de date
    await batch.commit();
    console.log('✅ Baza de date a fost populată cu succes! Poți șterge acest fișier dacă vrei.');
    process.exit(0); // Oprim scriptul după ce termină

  } catch (error) {
    console.error('❌ Eroare la adăugarea utilizatorilor:', error);
    process.exit(1);
  }
};

generareEchipe();