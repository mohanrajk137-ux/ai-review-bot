/**
 * ╔══════════════════════════════════════════════════════════╗
 * ║   AI REVIEW BOT v3.0 — Backend Server                  ║
 * ║   Developer: Mohanraj K | mohanrajk137@gmail.com        ║
 * ║   Supports: PDF, DOCX, PPTX, PPT, TXT, MD              ║
 * ╚══════════════════════════════════════════════════════════╝
 */

const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const multer     = require('multer');
const nodemailer = require('nodemailer');
const pdfParse   = require('pdf-parse');
const mammoth    = require('mammoth');
const officeParser = require('officeparser');

const { analyzeDocument } = require('./reviewEngine');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, '../client')));

// ─── Multer — accept all supported file types ─────────────────────────────────
const ALLOWED_EXTS = /\.(pdf|docx|doc|pptx|ppt|txt|md)$/i;
const ALLOWED_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
  'application/msword',                                                        // doc
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',// pptx
  'application/vnd.ms-powerpoint',                                             // ppt
  'text/plain',
  'text/markdown'
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB max
  fileFilter: (req, file, cb) => {
    const extOk  = ALLOWED_EXTS.test(file.originalname);
    const mimeOk = ALLOWED_MIMES.includes(file.mimetype) || file.mimetype.startsWith('text/');
    if (extOk || mimeOk) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: PDF, DOCX, DOC, PPTX, PPT, TXT, MD'));
    }
  }
});

// ─── Email Setup ──────────────────────────────────────────────────────────────
// Set EMAIL_USER and EMAIL_PASS as environment variables before running.
// EMAIL_PASS = Gmail App Password (NOT your regular Gmail password)
// Get it: Google Account → Security → 2-Step Verification → App Passwords
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER || 'mohanrajk137@gmail.com',
    pass: process.env.EMAIL_PASS || 'YOUR_GMAIL_APP_PASSWORD'
  }
});

// ─── File Text Extractor ──────────────────────────────────────────────────────
/**
 * extractTextFromFile
 * Extracts plain text from any supported file format.
 * @param {Buffer} buffer - File buffer from multer
 * @param {string} filename - Original file name (used to detect type)
 * @returns {Promise<string>} - Extracted plain text
 */
async function extractTextFromFile(buffer, filename) {
  const ext = filename.toLowerCase().match(/\.(\w+)$/)?.[1] || '';

  switch (ext) {

    // ── PDF ──────────────────────────────────────────────────────────────────
    case 'pdf': {
      const data = await pdfParse(buffer);
      return data.text || '';
    }

    // ── DOCX / DOC (Word) ─────────────────────────────────────────────────────
    case 'docx':
    case 'doc': {
      const result = await mammoth.extractRawText({ buffer });
      return result.value || '';
    }

    // ── PPTX / PPT (PowerPoint) ───────────────────────────────────────────────
    case 'pptx':
    case 'ppt': {
      // officeparser extracts text from pptx/ppt files
      const text = await new Promise((resolve, reject) => {
        officeParser.parseOfficeAsync(buffer, { outputErrorToConsole: false })
          .then(resolve)
          .catch(reject);
      });
      return text || '';
    }

    // ── TXT / MD ─────────────────────────────────────────────────────────────
    case 'txt':
    case 'md':
    default:
      return buffer.toString('utf-8');
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// Serve frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

/**
 * POST /analyze
 * Analyze pasted plain text
 * Body: { text: string, title?: string }
 */
app.post('/analyze', async (req, res) => {
  const { text, title } = req.body;

  if (!text || text.trim().length === 0)
    return res.status(400).json({ error: 'Please provide document text to analyze.' });
  if (text.trim().length < 30)
    return res.status(400).json({ error: 'Document is too short. Please add more content.' });

  try {
    const result = await analyzeDocument(text.trim(), title || '');
    setTimeout(() => res.json(result), 800);
  } catch (err) {
    console.error('Analysis error:', err);
    res.status(500).json({ error: 'Analysis failed. Please try again.' });
  }
});

/**
 * POST /analyze-file
 * Analyze uploaded file (PDF, DOCX, PPTX, TXT, MD)
 * Form-data field: "file"
 */
app.post('/analyze-file', upload.single('file'), async (req, res) => {
  if (!req.file)
    return res.status(400).json({ error: 'No file uploaded. Please select a file.' });

  const { originalname, buffer } = req.file;
  const title = originalname.replace(/\.(pdf|docx?|pptx?|txt|md)$/i, '');

  try {
    // Extract text from the file
    let text = await extractTextFromFile(buffer, originalname);
    text = text.trim();

    // Clean up excessive whitespace that can come from PDF/PPT parsing
    text = text.replace(/\n{4,}/g, '\n\n').replace(/\s{3,}/g, ' ');

    if (!text || text.length < 30) {
      return res.status(400).json({
        error: 'Could not extract enough text from this file. The file may be image-based, encrypted, or empty.'
      });
    }

    console.log(`📄 Analyzing: ${originalname} (${text.length} chars extracted)`);

    const result = await analyzeDocument(text, title);
    res.json({ ...result, sourceFile: originalname, fileType: originalname.split('.').pop().toUpperCase() });

  } catch (err) {
    console.error('File extraction error:', err.message);
    res.status(500).json({
      error: `Failed to read "${originalname}". Make sure the file is not corrupted or password-protected.`
    });
  }
});

/**
 * POST /feedback
 * Send user feedback email to developer
 * Body: { name, email, rating, message }
 */
app.post('/feedback', async (req, res) => {
  const { name, email, rating, message } = req.body;

  if (!name || !message)
    return res.status(400).json({ error: 'Name and message are required.' });

  const stars = '⭐'.repeat(Math.min(parseInt(rating) || 5, 5));

  const mailOptions = {
    from:    process.env.EMAIL_USER || 'mohanrajk137@gmail.com',
    to:      'mohanrajk137@gmail.com',
    replyTo: email || 'noreply@aireviewbot.com',
    subject: `${stars} AI Review Bot Feedback — from ${name}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f0f4f8;padding:24px;border-radius:12px">
        <div style="background:#00000a;padding:22px;border-radius:10px;margin-bottom:18px;text-align:center;border:1px solid #00ffa030">
          <h1 style="color:#00ffa0;margin:0;font-size:1.2rem;font-family:monospace;letter-spacing:.1em">⬡ AI REVIEW BOT — FEEDBACK</h1>
          <p style="color:#2a6a4a;margin:6px 0 0;font-size:0.8rem;font-family:monospace">// Developer: Mohanraj K</p>
        </div>
        <div style="background:white;padding:18px;border-radius:8px;margin-bottom:12px">
          <p><strong>👤 Name:</strong> ${name}</p>
          <p><strong>📧 Email:</strong> ${email || 'Not provided'}</p>
          <p><strong>⭐ Rating:</strong> ${stars} (${rating || 5}/5)</p>
        </div>
        <div style="background:white;padding:18px;border-radius:8px;margin-bottom:12px">
          <h3 style="color:#333;margin:0 0 10px">💬 Message</h3>
          <p style="color:#555;line-height:1.7;margin:0">${message}</p>
        </div>
        <p style="text-align:center;font-size:0.78rem;color:#888;font-family:monospace">
          // Received: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        </p>
      </div>`
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`✅ Feedback from ${name} → mohanrajk137@gmail.com`);
  } catch (err) {
    console.error('Email error:', err.message);
  }

  res.json({ success: true });
});

// ─── Error Handlers ───────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE')
      return res.status(400).json({ error: 'File too large. Maximum size is 20MB.' });
    return res.status(400).json({ error: err.message });
  }
  if (err.message?.includes('Unsupported file type')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ─── 404 ─────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║  AI Review Bot v3.0 — ONLINE         ║`);
  console.log(`║  http://localhost:${PORT}               ║`);
  console.log(`║  Developer: Mohanraj K               ║`);
  console.log(`║  mohanrajk137@gmail.com              ║`);
  console.log(`╚══════════════════════════════════════╝\n`);
  console.log(`📄 Supported: PDF | DOCX | DOC | PPTX | PPT | TXT | MD\n`);
});

module.exports = app;
