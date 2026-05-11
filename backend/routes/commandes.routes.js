const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, roleMiddleware } = require('../middleware/auth.middleware');

// POST /api/commandes — Créer une commande (client)
router.post('/', authMiddleware, roleMiddleware('client'), async (req, res) => {
  const {
    transporteur_id, destination_id, description_colis,
    poids_kg, adresse_depart, adresse_arrivee, note_client
  } = req.body;

  if (!transporteur_id || !destination_id || !adresse_depart || !adresse_arrivee) {
    return res.status(400).json({ success: false, message: 'Champs obligatoires manquants.' });
  }

  try {
    // Calcul du prix
    const [prixRows] = await db.execute(
      'SELECT prix_fcfa, prix_par_kg FROM prix WHERE transporteur_id = ? AND destination_id = ?',
      [transporteur_id, destination_id]
    );

    let prix_total = 0;
    if (prixRows.length > 0) {
      const p = prixRows[0];
      prix_total = parseFloat(p.prix_fcfa);
      if (poids_kg && p.prix_par_kg) {
        prix_total += parseFloat(poids_kg) * parseFloat(p.prix_par_kg);
      }
    }

    const [result] = await db.execute(`
      INSERT INTO commandes 
        (client_id, transporteur_id, destination_id, description_colis, poids_kg, adresse_depart, adresse_arrivee, prix_total, note_client)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [req.user.id, transporteur_id, destination_id, description_colis, poids_kg, adresse_depart, adresse_arrivee, prix_total, note_client]);

    // Créer automatiquement l'entrée livraison
    await db.execute(
      'INSERT INTO livraisons (commande_id, statut) VALUES (?, ?)',
      [result.insertId, 'prepare']
    );

    res.status(201).json({
      success: true,
      message: 'Commande créée avec succès.',
      data: { id: result.insertId, prix_total }
    });
  } catch (error) {
    console.error('Erreur commande:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/commandes — Liste des commandes (selon le rôle)
router.get('/', authMiddleware, async (req, res) => {
  try {
    let query;
    let params;

    if (req.user.role === 'client') {
      query = `
        SELECT c.*, 
          t.nom_entreprise, t.type_vehicule,
          d.ville_depart, d.ville_arrivee,
          l.statut as statut_livraison, l.localisation_actuelle
        FROM commandes c
        JOIN transporteurs t ON c.transporteur_id = t.id
        JOIN destinations d ON c.destination_id = d.id
        LEFT JOIN livraisons l ON c.id = l.commande_id
        WHERE c.client_id = ?
        ORDER BY c.cree_le DESC
      `;
      params = [req.user.id];
    } else if (req.user.role === 'transporteur') {
      const [trans] = await db.execute('SELECT id FROM transporteurs WHERE user_id = ?', [req.user.id]);
      if (trans.length === 0) return res.json({ success: true, data: [] });
      query = `
        SELECT c.*,
          u.nom as client_nom, u.prenom as client_prenom, u.telephone as client_tel,
          d.ville_depart, d.ville_arrivee,
          l.statut as statut_livraison
        FROM commandes c
        JOIN users u ON c.client_id = u.id
        JOIN destinations d ON c.destination_id = d.id
        LEFT JOIN livraisons l ON c.id = l.commande_id
        WHERE c.transporteur_id = ?
        ORDER BY c.cree_le DESC
      `;
      params = [trans[0].id];
    } else {
      query = `
        SELECT c.*,
          u.nom as client_nom, u.prenom as client_prenom,
          t.nom_entreprise,
          d.ville_depart, d.ville_arrivee
        FROM commandes c
        JOIN users u ON c.client_id = u.id
        JOIN transporteurs t ON c.transporteur_id = t.id
        JOIN destinations d ON c.destination_id = d.id
        ORDER BY c.cree_le DESC
      `;
      params = [];
    }

    const [rows] = await db.execute(query, params);
    res.json({ success: true, data: rows, total: rows.length });
  } catch (error) {
    console.error('Erreur liste commandes:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// GET /api/commandes/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT c.*,
        u.nom as client_nom, u.prenom as client_prenom, u.telephone as client_tel,
        t.nom_entreprise, t.type_vehicule,
        d.ville_depart, d.ville_arrivee, d.distance_km,
        l.statut as statut_livraison, l.localisation_actuelle,
        l.date_enlevement, l.date_livraison_prevue, l.date_livraison_reelle
      FROM commandes c
      JOIN users u ON c.client_id = u.id
      JOIN transporteurs t ON c.transporteur_id = t.id
      JOIN destinations d ON c.destination_id = d.id
      LEFT JOIN livraisons l ON c.id = l.commande_id
      WHERE c.id = ?
    `, [req.params.id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Commande introuvable.' });
    }

    const [rdv] = await db.execute(
      'SELECT * FROM rendez_vous WHERE commande_id = ?',
      [req.params.id]
    );

    res.json({ success: true, data: { ...rows[0], rendez_vous: rdv } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// PUT /api/commandes/:id/statut — Changer statut (transporteur/admin)
router.put('/:id/statut', authMiddleware, roleMiddleware('transporteur', 'admin'), async (req, res) => {
  const { statut } = req.body;
  const statutsValides = ['en_attente', 'accepte', 'en_cours', 'livre', 'annule'];

  if (!statutsValides.includes(statut)) {
    return res.status(400).json({ success: false, message: 'Statut invalide.' });
  }

  try {
    await db.execute('UPDATE commandes SET statut = ? WHERE id = ?', [statut, req.params.id]);
    res.json({ success: true, message: 'Statut mis à jour.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

module.exports = router;