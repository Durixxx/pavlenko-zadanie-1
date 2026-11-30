CREATE DATABASE IF NOT EXISTS kniznica_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_slovak_ci;

USE kniznica_db;

CREATE TABLE IF NOT EXISTS knihy (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nazov VARCHAR(120) NOT NULL,
    autor VARCHAR(150) NOT NULL,
    rok SMALLINT UNSIGNED NOT NULL,
    cena DECIMAL(10, 2) NOT NULL,
    pocet_kusov INT NOT NULL DEFAULT 3,           -- Cvičenie 11
    kategoria VARCHAR(50) NOT NULL DEFAULT 'Beletria', -- Cvičenie 11
    PRIMARY KEY (id)
);

-- Cvičenie 10: používatelia (heslá sa ukladajú iba ako bcrypt hash)
CREATE TABLE IF NOT EXISTS pouzivatelia (
    id INT AUTO_INCREMENT PRIMARY KEY,
    meno VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    heslo_hash VARCHAR(255) NOT NULL,
    vytvoreny TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Cvičenie 11: výpožičky (postup krok za krokom s ALTER je v súbore cvicenie11.sql)
CREATE TABLE IF NOT EXISTS vypozicky (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pouzivatel_id INT NOT NULL,
    kniha_id INT NOT NULL,
    datum_vypozicky DATE NOT NULL,
    vratena BOOLEAN NOT NULL DEFAULT FALSE,
    poznamka VARCHAR(200)
);
