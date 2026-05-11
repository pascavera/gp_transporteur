const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, roleMiddleware } = require('../middleware/auth.middleware');

// ===== RENDEZ-VOUS =====

// POST /api/rendez-vous
router.post('/', authMiddleware, async (req, res) => {
  const { commande_id, date_rdv, lieu_rdv, note } = req.body;

  if (!commande_id || !date_rdv || !lieu_rdv) {
    return res.status(400).json({ success: false, message: 'Champs requis manquants.' });
  }

  try {
    const [commande] = await db.execute(
      'SELECT client_id, transporteur_id FROM commandes WHERE id = ?',
      [commande_id]
    );

    if (commande.length === 0) {
      return res.status(404).json({ success: false, message: 'Commande introuvable.' });
    }

    const { client_id, transporteur_id } = commande[0];

    const [result] = await db.execute(`
      INSERT INTO rendez_vous (commande_id, client_id, transporteur_id, date_rdv, lieu_rdv, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [commande_id, client_id, transporteur_id, date_rdv, lieu_rdv, note || null]);

    res.status(201).json({
      success: true,
      message: 'Rendez-vous planifié.',
      data: { id: result.insertId }
    });
  } catch (error) {
    console.error('Erreur RDV:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/rendez-vous
router.get('/', authMiddleware, async (req, res) => {
  try {
    let query;
    let params;

    if (req.user.role === 'client') {
      query = `
        SELECT rv.*, c.adresse_depart, c.adresse_arrivee,
          t.nom_entreprise, u.telephone as transporteur_tel,
          d.ville_depart, d.ville_arrivee
        FROM rendez_vous rv
        JOIN commandes c ON rv.commande_id = c.id
        JOIN transporteurs t ON rv.transporteur_id = t.id
        JOIN users u ON t.user_id = u.id
        JOIN destinations d ON c.destination_id = d.id
        WHERE rv.client_id = ?
        ORDER BY rv.date_rdv ASC
      `;
      params = [req.user.id];
    } else if (req.user.role === 'transporteur') {
      const [trans] = await db.execute('SELECT id FROM transporteurs WHERE user_id = ?', [req.user.id]);
      if (trans.length === 0) return res.json({ success: true, data: [] });
      query = `
        SELECT rv.*,
          u.nom as client_nom, u.prenom as client_prenom, u.telephone as client_tel,
          d.ville_depart, d.ville_arrivee
        FROM rendez_vous rv
        JOIN commandes c ON rv.commande_id = c.id
        JOIN users u ON rv.client_id = u.id
        JOIN destinations d ON c.destination_id = d.id
        WHERE rv.transporteur_id = ?
        ORDER BY rv.date_rdv ASC
      `;
      params = [trans[0].id];
    } else {
      query = 'SELECT * FROM rendez_vous ORDER BY date_rdv ASC';
      params = [];
    }

    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// PUT /api/rendez-vous/:id/statut
router.put('/:id/statut', authMiddleware, async (req, res) => {
  const { statut } = req.body;
  const statutsValides = ['planifie', 'confirme', 'annule', 'effectue'];

  if (!statutsValides.includes(statut)) {
    return res.status(400).json({ success: false, message: 'Statut invalide.' });
  }

  try {
    await db.execute('UPDATE rendez_vous SET statut = ? WHERE id = ?', [statut, req.params.id]);
    res.json({ success: true, message: 'Statut RDV mis à jour.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// ===== LIVRAISONS =====

// GET /api/livraisons/:commande_id
router.get('/livraison/:commande_id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT l.*, 
        c.description_colis, c.poids_kg,
        d.ville_depart, d.ville_arrivee,
        t.nom_entreprise
      FROM livraisons l
      JOIN commandes c ON l.commande_id = c.id
      JOIN destinations d ON c.destination_id = d.id
      JOIN transporteurs t ON c.transporteur_id = t.id
      WHERE l.commande_id = ?
    `, [req.params.commande_id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Livraison introuvable.' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// PUT /api/livraisons/:id — Mettre à jour livraison (transporteur)
router.put('/livraison/:id', authMiddleware, roleMiddleware('transporteur', 'admin'), async (req, res) => {
  const { statut, localisation_actuelle, date_enlevement, date_livraison_prevue, date_livraison_reelle, remarques } = req.body;

  try {
    await db.execute(`
      UPDATE livraisons 
      SET statut=?, localisation_actuelle=?, date_enlevement=?, 
          date_livraison_prevue=?, date_livraison_reelle=?, remarques=?
      WHERE id=?
    `, [statut, localisation_actuelle, date_enlevement, date_livraison_prevue, date_livraison_reelle, remarques, req.params.id]);

    // Si livré, mettre à jour la commande
    if (statut === 'livre') {
      await db.execute(
        'UPDATE commandes SET statut = ? WHERE id = (SELECT commande_id FROM livraisons WHERE id = ?)',
        ['livre', req.params.id]
      );
    }

    res.json({ success: true, message: 'Livraison mise à jour.' });
  } catch (error) {
    console.error('Erreur livraison update:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/destinations
router.get('/destinations', async (req, res) => {
  try {
    const { search } = req.query;
    let query = 'SELECT * FROM destinations';
    const params = [];

    if (search) {
      query += ' WHERE ville_depart LIKE ? OR ville_arrivee LIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY ville_depart ASC';
    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

module.exports = router;