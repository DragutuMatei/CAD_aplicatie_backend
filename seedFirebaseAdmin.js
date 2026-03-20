const bcrypt = require('bcryptjs');
const { db } = require('./config/firebase');

const createAdmin = async () => {
  try {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash("parolaSigura123", salt);

    await db.collection('admins').add({
      username: "responsabil",
      password: hashedPassword,
      activeToken: null, 
      createdAt: new Date()
    });

    console.log(" Contul de Admin a fost creat cu succes în Firebase!");
    process.exit(0);
  } catch (error) {
    console.error(" Eroare:", error);
    process.exit(1);
  }
};

createAdmin();