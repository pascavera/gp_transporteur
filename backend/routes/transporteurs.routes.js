const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, roleMiddleware } = require('../middleware/auth.middleware');

// GET /api/transporteurs?destination_id=&type_vehicule=
router.get('/', async (req, res) => {
  try {
    const { destination_id, type_vehicule, ville_depart, ville_arrivee } = req.query;

    let query = `
      SELECT 
        t.id, t.nom_entreprise, t.description, t.type_vehicule,
        t.capacite_kg, t.note_moyenne, t.nombre_avis, t.est_disponible,
        u.nom, u.prenom, u.telephone,
        p.prix_fcfa, p.prix_par_kg, p.delai_livraison_jours,
        d.ville_depart, d.ville_arrivee, d.distance_km, d.id as destination_id
      FROM transporteurs t
      JOIN users u ON t.user_id = u.id
      LEFT JOIN prix p ON t.id = p.transporteur_id
      LEFT JOIN destinations d ON p.destination_id = d.id
      WHERE t.est_disponible = TRUE
    `;

    const params = [];

    if (destination_id) {
      query += ' AND d.id = ?';
      params.push(destination_id);
    }
    if (type_vehicule) {
      query += ' AND t.type_vehicule = ?';
      params.push(type_vehicule);
    }
    if (ville_depart) {
      query += ' AND d.ville_depart LIKE ?';
      params.push(`%${ville_depart}%`);
    }
    if (ville_arrivee) {
      query += ' AND d.ville_arrivee LIKE ?';
      params.push(`%${ville_arrivee}%`);
    }

    query += ' ORDER BY t.note_moyenne DESC, p.prix_fcfa ASC';

    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows, total: rows.length });
  } catch (error) {
    console.error('Erreur transporteurs:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/transporteurs/:id
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        t.*, u.nom, u.prenom, u.telephone, u.email
      FROM transporteurs t
      JOIN users u ON t.user_id = u.id
      WHERE t.id = ?
    `, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Transporteur introuvable.' });
    }

    const [prix] = await db.execute(`
      SELECT p.*, d.ville_depart, d.ville_arrivee, d.distance_km
      FROM prix p
      JOIN destinations d ON p.destination_id = d.id
      WHERE p.transporteur_id = ?
    `, [req.params.id]);

    const [avis] = await db.execute(`
      SELECT a.note, a.commentaire, a.cree_le, u.nom, u.prenom
      FROM avis a
      JOIN users u ON a.client_id = u.id
      WHERE a.transporteur_id = ?
      ORDER BY a.cree_le DESC LIMIT 10
    `, [req.params.id]);

    res.json({ success: true, data: { ...rows[0], prix, avis } });
  } catch (error) {
    console.error('Erreur transporteur detail:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/transporteurs/mon-profil (pour le transporteur connecté)
router.get('/profil/moi', authMiddleware, roleMiddleware('transporteur'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT * FROM transporteurs WHERE user_id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Profil transporteur introuvable.' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// PUT /api/transporteurs/:id (mise à jour par le transporteur)
router.put('/:id', authMiddleware, roleMiddleware('transporteur', 'admin'), async (req, res) => {
  const { nom_entreprise, description, type_vehicule, capacite_kg, est_disponible } = req.body;
  try {
    await db.execute(`
      UPDATE transporteurs 
      SET nom_entreprise=?, description=?, type_vehicule=?, capacite_kg=?, est_disponible=?
      WHERE id=?
    `, [nom_entreprise, description, type_vehicule, capacite_kg, est_disponible, req.params.id]);

    res.json({ success: true, message: 'Profil mis à jour.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

module.exports = router;