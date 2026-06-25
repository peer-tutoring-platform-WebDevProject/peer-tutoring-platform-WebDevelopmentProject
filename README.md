## Setup Instructions

### Required Software

Before running the project, make sure you have the following installed:

- **Visual Studio Code**
- **Node.js** (https://nodejs.org/)
- **MySQL** (MySQL Server + MySQL Workbench)
- **Git**

### Required VS Code Extensions

Install the following extension:

- **Live Server**

### Backend Setup

Open a terminal inside the `backend` folder and run:

```bash
npm init -y
npm install express mysql2 cors bcrypt
```

### Running the Backend

Navigate to the `backend` folder and start the server:

```bash
node server.js
```

### Running the Frontend

1. Open the project in Visual Studio Code.
2. Open `index.html`.
3. Right-click anywhere inside the file.
4. Select **Open with Live Server**.

The website will open automatically in your browser.

### Windows PowerShell Note

If you receive the error:

```
npm.ps1 cannot be loaded because running scripts is disabled on this system
```

Either:

- Use **Command Prompt** instead of **PowerShell** in VS Code.

or run the following command in **PowerShell as Administrator**:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Then restart VS Code.