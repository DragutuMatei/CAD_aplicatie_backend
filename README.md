
```
# 3D Printing Competition Scheduler - Backend API

This is the backend service for the 3D Printing Competition management system. It acts as the central logic unit for managing competitor queues, assigning teams to printers, tracking printing progress in real-time, and handling file uploads.

## 🚀 Features

- **Queue Management:** Competitors can register, enter the queue, and upload their `.stl` files.
- **Admin Control:** Secured admin endpoints to assign teams to printers and manage job statuses.
- **Printer Tracking:** Real-time status updates (Idle, Printing, Error) and progress estimation.
- **Maintenance Logs:** Admins can log errors or status updates for specific printers.
- **Public Dashboard Data:** Logic to calculate and serve the "Next Free Slot" time for the public display.
- **Security:** JWT (JSON Web Token) authentication for administrative actions.

## 🛠️ Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MongoDB (via Mongoose)
- **File Handling:** Multer (for saving `.stl` files locally)
- **Authentication:** JWT & BcryptJS

---

## ⚙️ Setup & Installation

### 1. Prerequisites
- [Node.js](https://nodejs.org/) installed.
- [MongoDB](https://www.mongodb.com/) installed and running locally or via Atlas.

### 2. Installation
Clone the repository and install dependencies:
```bash
git clone <repository-url>
cd project-folder
npm install

```

### 3. Environment Configuration

Create a `.env` file in the root directory and add the following variables:

Code snippet

```
PORT=3000
MONGO_URI=mongodb://localhost:27017/printing_competition
JWT_SECRET=change_this_to_a_secure_random_string

```

### 4. Database Seeding (First Run Only)

To access the admin panel, you need an initial admin account. Run the seed script to create the default user:

Bash

```
node seedAdmin.js

```

_Default credentials created: `responsabil` / `parolaSigura123`_

### 5. Running the Server

Bash

```
# For development (with auto-restart via nodemon)
npm run dev

# For production
npm start

```

The server will start at `http://localhost:3000`.

----------

## 📡 API Documentation

### 🟢 Public Endpoints

_These routes are accessible without a token and supply data to the public dashboard and registration forms._

**Method**

**Endpoint**

**Description**

**Body / Notes**

**POST**

`/api/queue/join`

Register a new team

**Form-Data:** `teamName`, `phone`, `file` (.stl)

**GET**

`/api/queue/waiting-list`

Get list of teams in queue

Returns array of teams sorted by join time.

**GET**

`/api/queue/next-free-slot`

Get next available time

Returns timestamp and message.

**GET**

`/api/admin/printers`

Get all printers status

Returns status, current team, and logs.

### 🔴 Admin Endpoints (Secured)

_Requires Header: `Authorization: Bearer <YOUR_TOKEN>`_

**Method**

**Endpoint**

**Description**

**Body JSON**

**POST**

`/api/auth/login`

Login to receive JWT

`{ "username": "...", "password": "..." }`

**POST**

`/api/admin/assign`

Start a print job

`{ "printerId": "...", "teamId": "...", "durationInMinutes": 60 }`

**POST**

`/api/admin/log/:id`

Add log/error to printer

`{ "message": "Nozzle clogged", "status": "error" }`

**PUT**

`/api/admin/complete/:id`

Finish print & free printer

_(No body required)_

**GET**

`/api/admin/download/:id`

Download team's file

_(Returns binary file stream)_

----------

## 📂 Folder Structure

Plaintext

```
/
├── models/          # Mongoose Schemas (Team, Printer, Admin)
├── routes/          # API Route handlers (queue, admin, auth)
├── middleware/      # Auth verification & File upload config
├── uploads/         # Storage folder for uploaded 3D files
├── index.js         # Main application entry point
└── seedAdmin.js     # Script to create the first admin user

```

## 📝 Developer Notes

1.  **File Uploads:** The system is configured to accept `.stl` and `.obj` files only. Files are stored in the `/uploads` directory.
    
2.  **Progress Bar Logic:** The backend provides `startTime` and `estimatedEndTime`. The frontend client is responsible for calculating the percentage:
    
    `Progress % = ((CurrentTime - startTime) / (endTime - startTime)) * 100`
    
3.  **Logs:** Logs added via the admin panel are appended to the printer object and are visible on the public dashboard API immediately.