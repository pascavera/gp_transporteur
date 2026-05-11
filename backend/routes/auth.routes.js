const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
require('dotenv').config();

// POST /api/auth/register
router.post('/register', [
  body('nom').notEmpty().withMessage('Le nom est requis'),
  body('prenom').notEmpty().withMessage('Le prénom est requis'),
  body('email').isEmail().withMessage('Email invalide'),
  body('mot_de_passe').isLength({ min: 6 }).withMessage('Mot de passe min 6 caractères'),
  body('role').optional().isIn(['client', 'transporteur']).withMessage('Rôle invalide')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { nom, prenom, email, telephone, mot_de_passe, role = 'client' } = req.body;

  try {
    const [existing] = await db.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'Cet email est déjà utilisé.' });
    }

    const hash = await bcrypt.hash(mot_de_passe, 10);
    const [result] = await db.execute(
      'INSERT INTO users (nom, prenom, email, telephone, mot_de_passe, role) VALUES (?, ?, ?, ?, ?, ?)',
      [nom, prenom, email, telephone || null, hash, role]
    );

    // Si transporteur, créer automatiquement le profil dans la table transporteurs
    if (role === 'transporteur') {
      await db.execute(
        `INSERT INTO transporteurs (user_id, nom_entreprise, description, type_vehicule, capacite_kg, note_moyenne, nombre_avis)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          result.insertId,
          `Transport ${prenom} ${nom}`,
          'Profil en cours de configuration.',
          'camion',
          1000,
          0,
          0
        ]
      );
    }

    const token = jwt.sign(
      { id: result.insertId, email, role, nom, prenom },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.status(201).json({
      success: true,
      message: 'Compte créé avec succès.',
      token,
      user: { id: result.insertId, nom, prenom, email, role }
    });
  } catch (error) {
    console.error('Erreur register:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().withMessage('Email invalide'),
  body('mot_de_passe').notEmpty().withMessage('Mot de passe requis')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { email, mot_de_passe } = req.body;

  try {
    const [rows] = await db.execute(
      'SELECT id, nom, prenom, email, mot_de_passe, role, est_actif FROM users WHERE email = ?',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Email ou mot de passe incorrect.' });
    }

    const user = rows[0];

    if (!user.est_actif) {
      return res.status(403).json({ success: false, message: 'Compte désactivé.' });
    }

    const isMatch = await bcrypt.compare(mot_de_passe, user.mot_de_passe);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Email ou mot de passe incorrect.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    res.json({
      success: true,
      message: 'Connexion réussie.',
      token,
      user: { id: user.id, nom: user.nom, prenom: user.prenom, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error('Erreur login:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/auth/me
router.get('/me', require('../middleware/auth.middleware').authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id, nom, prenom, email, telephone, role, cree_le FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Utilisateur introuvable.' });
    }
    res.json({ success: true, user: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

module.exports = router;