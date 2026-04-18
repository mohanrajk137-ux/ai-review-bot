# 🤖 AI Review Bot v3.0
**Developer: Mohanraj K | mohanrajk137@gmail.com**

---

## 📁 FOLDER STRUCTURE

```
ai-review-bot/
├── client/
│   └── index.html           ← Frontend (Cyberpunk UI)
├── server/
│   ├── server.js            ← Express API Server
│   └── reviewEngine.js      ← AI Analysis Engine
├── package.json
└── README.md
```

---

## 📄 SUPPORTED FILE TYPES

| Format | Library Used |
|--------|-------------|
| PDF    | pdf-parse   |
| DOCX   | mammoth     |
| DOC    | mammoth     |
| PPTX   | officeparser|
| PPT    | officeparser|
| TXT    | built-in    |
| MD     | built-in    |

---

## ⚙️ GMAIL APP PASSWORD SETUP

Required for feedback emails to work:

1. Go to **myaccount.google.com**
2. Click **Security** → Enable **2-Step Verification**
3. Go to **App Passwords** → Create one → Copy 16-char code

---

## 🚀 RUN LOCALLY

```bash
# Step 1: Go to project folder
cd ai-review-bot

# Step 2: Install all packages
npm install

# Step 3: Set email env vars (Windows PowerShell)
$env:EMAIL_USER="mohanrajk137@gmail.com"
$env:EMAIL_PASS="your-16-char-app-password"

# Mac/Linux:
# export EMAIL_USER="mohanrajk137@gmail.com"
# export EMAIL_PASS="your-16-char-app-password"

# Step 4: Start server
npm start

# Step 5: Open browser
# http://localhost:3000
```

---

## 🌐 DEPLOY ON RENDER.COM

### Step 1 — Push to GitHub
```bash
git init
git add .
git commit -m "AI Review Bot v3.0"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/ai-review-bot.git
git push -u origin main
```

### Step 2 — Create Web Service on Render
1. Go to **render.com** → Sign up with GitHub
2. Click **New +** → **Web Service**
3. Select your `ai-review-bot` repo
4. Fill settings:

| Field | Value |
|-------|-------|
| Build Command | `npm install` |
| Start Command | `node server/server.js` |
| Plan | Free |

### Step 3 — Add Environment Variables
In Render → Your Service → **Environment** tab:

| Key | Value |
|-----|-------|
| EMAIL_USER | mohanrajk137@gmail.com |
| EMAIL_PASS | your-gmail-app-password |

### Step 4 — Deploy!
Click **Create Web Service** → Wait 2-3 min

Your live URL:
```
https://ai-review-bot.onrender.com
```

> ⚠️ Free tier sleeps after 15min inactivity. First visit after sleep ~30s to wake up.
