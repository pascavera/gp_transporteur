-- ============================================
-- Base de données : GP Transporteurs
-- Auteur : Projet EPF Africa M1 Info 2025-2026
-- ============================================

CREATE DATABASE IF NOT EXISTS gp_transporteurs
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE gp_transporteurs;

-- ========================
-- TABLE : users
-- ========================
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  prenom VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  telephone VARCHAR(20),
  mot_de_passe VARCHAR(255) NOT NULL,
  role ENUM('client', 'transporteur', 'admin') NOT NULL DEFAULT 'client',
  est_actif BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ========================
-- TABLE : destinations
-- ========================
CREATE TABLE IF NOT EXISTS destinations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ville_depart VARCHAR(100) NOT NULL,
  ville_arrivee VARCHAR(100) NOT NULL,
  distance_km DECIMAL(8,2),
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ========================
-- TABLE : transporteurs
-- ========================
CREATE TABLE IF NOT EXISTS transporteurs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  nom_entreprise VARCHAR(200) NOT NULL,
  description TEXT,
  type_vehicule ENUM('camion', 'camionnette', 'moto', 'voiture', 'autre') NOT NULL DEFAULT 'camion',
  capacite_kg DECIMAL(10,2),
  photo_vehicule VARCHAR(255),
  note_moyenne DECIMAL(3,2) DEFAULT 0,
  nombre_avis INT DEFAULT 0,
  est_disponible BOOLEAN DEFAULT TRUE,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ========================
-- TABLE : prix
-- ========================
CREATE TABLE IF NOT EXISTS prix (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transporteur_id INT NOT NULL,
  destination_id INT NOT NULL,
  prix_fcfa DECIMAL(12,2) NOT NULL,
  prix_par_kg DECIMAL(8,2),
  delai_livraison_jours INT DEFAULT 1,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (transporteur_id) REFERENCES transporteurs(id) ON DELETE CASCADE,
  FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE
);

-- ========================
-- TABLE : commandes
-- ========================
CREATE TABLE IF NOT EXISTS commandes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  transporteur_id INT NOT NULL,
  destination_id INT NOT NULL,
  description_colis TEXT,
  poids_kg DECIMAL(10,2),
  statut ENUM('en_attente', 'accepte', 'en_cours', 'livre', 'annule') NOT NULL DEFAULT 'en_attente',
  prix_total DECIMAL(12,2),
  adresse_depart TEXT NOT NULL,
  adresse_arrivee TEXT NOT NULL,
  note_client VARCHAR(500),
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (transporteur_id) REFERENCES transporteurs(id),
  FOREIGN KEY (destination_id) REFERENCES destinations(id)
);

-- ========================
-- TABLE : rendez_vous
-- ========================
CREATE TABLE IF NOT EXISTS rendez_vous (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL,
  client_id INT NOT NULL,
  transporteur_id INT NOT NULL,
  date_rdv DATETIME NOT NULL,
  lieu_rdv VARCHAR(300) NOT NULL,
  statut ENUM('planifie', 'confirme', 'annule', 'effectue') NOT NULL DEFAULT 'planifie',
  note TEXT,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE,
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (transporteur_id) REFERENCES transporteurs(id)
);

-- ========================
-- TABLE : livraisons
-- ========================
CREATE TABLE IF NOT EXISTS livraisons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL UNIQUE,
  statut ENUM('prepare', 'enleve', 'en_transit', 'en_livraison', 'livre', 'echec') NOT NULL DEFAULT 'prepare',
  localisation_actuelle VARCHAR(300),
  date_enlevement DATETIME,
  date_livraison_prevue DATETIME,
  date_livraison_reelle DATETIME,
  remarques TEXT,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  mis_a_jour_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (commande_id) REFERENCES commandes(id) ON DELETE CASCADE
);

-- ========================
-- TABLE : avis
-- ========================
CREATE TABLE IF NOT EXISTS avis (
  id INT AUTO_INCREMENT PRIMARY KEY,
  commande_id INT NOT NULL,
  client_id INT NOT NULL,
  transporteur_id INT NOT NULL,
  note INT NOT NULL CHECK (note BETWEEN 1 AND 5),
  commentaire TEXT,
  cree_le TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (commande_id) REFERENCES commandes(id),
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (transporteur_id) REFERENCES transporteurs(id)
);

-- ========================
-- DONNÉES DE TEST
-- ========================

-- Destinations Sénégal
INSERT INTO destinations (ville_depart, ville_arrivee, distance_km) VALUES
('Dakar', 'Thiès', 70),
('Dakar', 'Saint-Louis', 270),
('Dakar', 'Touba', 195),
('Dakar', 'Kaolack', 195),
('Dakar', 'Ziguinchor', 485),
('Dakar', 'Tambacounda', 465),
('Thiès', 'Kaolack', 130),
('Saint-Louis', 'Touba', 190),
('Dakar', 'Mbour', 80),
('Dakar', 'Diourbel', 145);

-- Utilisateurs de test (mot de passe : Test1234! hashé)
INSERT INTO users (nom, prenom, email, telephone, mot_de_passe, role) VALUES
('Diallo', 'Mamadou', 'admin@gptransporteurs.sn', '+221771000001', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin'),
('Fall', 'Fatou', 'client@test.sn', '+221771000002', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'client'),
('Ndiaye', 'Ibrahima', 'transporteur@test.sn', '+221771000003', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'transporteur');

-- Transporteur de test
INSERT INTO transporteurs (user_id, nom_entreprise, description, type_vehicule, capacite_kg, note_moyenne, nombre_avis) VALUES
(3, 'Transport Ndiaye & Fils', 'Spécialiste du transport de marchandises au Sénégal depuis 2010.', 'camion', 5000, 4.5, 12);

-- Prix de test
INSERT INTO prix (transporteur_id, destination_id, prix_fcfa, prix_par_kg, delai_livraison_jours) VALUES
(1, 1, 15000, 300, 1),
(1, 2, 35000, 500, 2),
(1, 3, 25000, 400, 1),
(1, 4, 25000, 400, 2),
(1, 5, 75000, 800, 3),
(1, 9, 12000, 250, 