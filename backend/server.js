const express = require('express');
const cors = require('cors');
const { execSync } = require('child_process');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ========================
// Middlewares globaux
// ========================
app.use(cors({
  origin: ['http://localhost:4200', 'http://localhost:4201'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ========================
// Logging simple
// ========================
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ========================
// Routes
// ========================
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/transporteurs', require('./routes/transporteurs.routes'));
app.use('/api/commandes', require('./routes/commandes.routes'));
app.use('/api', require('./routes/rdv-livraisons.routes'));

// Route santé
app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'API GP Transporteurs opérationnelle 🚛', version: '1.0.0' });
});

// ========================
// Gestion des erreurs 404
// ========================
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route introuvable.' });
});

// ========================
// Gestion des erreurs globales
// ========================
app.use((err, _req, res, _next) => {
  console.error('Erreur non gérée:', err);
  res.status(500).json({ success: false, message: 'Erreur interne du serveur.' });
});

app.listen(PORT, () => {
  console.log(`\n🚛 GP Transporteurs API démarrée`);
  console.log(`📡 Port        : http://localhost:${PORT}`);
  console.log(`🏥 Health check: http://localhost:${PORT}/api/health\n`);
});

module.exports = app;