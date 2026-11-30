-- Cvičenie 11: výpožičky (CREATE, ALTER, INSERT, UPDATE)
-- Spustiť raz v phpMyAdmin nad databázou kniznica_db (záložka SQL).

USE kniznica_db;

-- 1. CREATE: Vytvorenie tabuľky výpožičiek
CREATE TABLE vypozicky (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pouzivatel_id INT NOT NULL,
    kniha_id INT NOT NULL,
    datum_vypozicky DATE NOT NULL,
    vratena BOOLEAN NOT NULL DEFAULT FALSE
);

-- 2. ALTER: Rozšírenie tabuľky knihy o počet kusov na sklade a kategóriu
ALTER TABLE knihy
    ADD COLUMN pocet_kusov INT NOT NULL DEFAULT 3,
    ADD COLUMN kategoria VARCHAR(50) NOT NULL DEFAULT 'Beletria';

-- 3. ALTER: Doplnenie stĺpca poznamka do tabuľky vypozicky
ALTER TABLE vypozicky
    ADD COLUMN poznamka VARCHAR(200);

-- Doplnenie kníh, aby zostavy 2 a 3 v module Výstupy mali čo zobraziť
INSERT INTO knihy (nazov, autor, rok, cena) VALUES
    ('Hobit', 'J. R. R. Tolkien', 1937, 11.90),
    ('Pán prsteňov: Spoločenstvo prsteňa', 'J. R. R. Tolkien', 1954, 18.50),
    ('Duna', 'Frank Herbert', 1965, 14.90);

-- 4. UPDATE: Nastavenie kategórií existujúcim knihám (upravené podľa našich dát)
UPDATE knihy SET kategoria = 'Fantasy', pocet_kusov = 4 WHERE nazov LIKE '%Hobit%';
UPDATE knihy SET kategoria = 'Sci-Fi', pocet_kusov = 2 WHERE nazov LIKE '%1984%' OR nazov LIKE '%Duna%';
UPDATE knihy SET kategoria = 'Fantasy', pocet_kusov = 1 WHERE nazov LIKE '%Pán prsteňov%' OR nazov LIKE '%Harry Potter%';
UPDATE knihy SET kategoria = 'Poézia' WHERE nazov LIKE '%sonety%';

-- 5. INSERT: Testovacie výpožičky pre používateľa Ján Novák (id = 2)
--    (v našej databáze používateľ s id = 1 neexistuje, knihy majú id 4, 5, 6)
INSERT INTO vypozicky (pouzivatel_id, kniha_id, datum_vypozicky, vratena, poznamka) VALUES
    (2, 4, '2026-11-10', FALSE, 'Predlzena vypozicka'),
    (2, 5, '2026-11-15', TRUE, NULL),
    (2, 6, '2026-11-22', FALSE, 'Poskodeny obal');
