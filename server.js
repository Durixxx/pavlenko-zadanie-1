// Balík dotenv je voliteľný – ak nie je nainštalovaný, server sa spustí
// s predvolenými hodnotami (localhost, root, bez hesla, kniznica_db).
try {
    require("dotenv").config();
} catch {
    console.log("Balík dotenv nie je nainštalovaný – používam predvolené nastavenia.");
}

const express = require("express");
const mysql = require("mysql2/promise");

// Funguje s balíkom bcryptjs aj bcrypt (oba majú rovnaké funkcie hash a compare).
let bcrypt;
try {
    bcrypt = require("bcryptjs");
} catch {
    bcrypt = require("bcrypt");
}

const app = express();
const port = Number(process.env.PORT) || 3000;
const db = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "kniznica_db",
    waitForConnections: true,
    connectionLimit: 10,
    // Dátumy (DATE) vracia ako text "2026-11-10", nie ako JS Date posunutý o časové pásmo.
    dateStrings: true
});

// Povolí volania API aj zo stránok spustených cez Live Server (napr. port 5501).
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        res.set("Access-Control-Allow-Origin", origin);
        res.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
        res.set("Access-Control-Allow-Headers", "Content-Type");
        // Cvičenie 11: dovolí prehliadaču posielať cookie user_id aj z Live Servera
        res.set("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
});

app.use(express.json({ limit: "10kb" }));

// Cvičenie 11: cookie-parser naplní req.cookies hodnotami z hlavičky Cookie.
// Ak balík nie je nainštalovaný, použije sa jednoduchá náhrada s rovnakým správaním.
let cookieParser;
try {
    cookieParser = require("cookie-parser");
} catch {
    cookieParser = () => (req, res, next) => {
        req.cookies = {};
        for (const cast of (req.headers.cookie || "").split(";")) {
            const rovnaSa = cast.indexOf("=");
            if (rovnaSa > 0) {
                try {
                    req.cookies[cast.slice(0, rovnaSa).trim()] = decodeURIComponent(cast.slice(rovnaSa + 1).trim());
                } catch {
                    // poškodenú cookie preskočíme
                }
            }
        }
        next();
    };
}
app.use(cookieParser());

app.use(express.static(__dirname));

// ID prihláseného používateľa z HttpOnly cookie user_id (alebo null, ak nie je platné).
function prihlasenyId(req) {
    const userId = Number(req.cookies.user_id);
    return Number.isInteger(userId) && userId > 0 ? userId : null;
}

// Cvičenie 10, úloha 1: vyhľadávanie (?hladat=) a zoraďovanie (?zoradit=&smer=)
app.get("/api/knihy", async (req, res) => {
    const hladat = String(req.query.hladat || "").trim();
    const zoradit = String(req.query.zoradit || "id");
    const smer = req.query.smer === "DESC" ? "DESC" : "ASC";

    // Whitelist povolených stĺpcov pre ORDER BY (ochrana pred SQL Injection) –
    // názov stĺpca nemožno nahradiť otáznikom, preto ho overujeme voči zoznamu.
    const povoleneStlpce = ["id", "nazov", "autor", "rok", "cena", "pocet_kusov"];
    const stlpec = povoleneStlpce.includes(zoradit) ? zoradit : "id";

    let sql = "SELECT id, nazov, autor, rok, cena, pocet_kusov FROM knihy";
    const parametre = [];

    if (hladat !== "") {
        // Hľadaný text ide cez zástupný znak ?, nie priamo do SQL.
        sql += " WHERE nazov LIKE ? OR autor LIKE ?";
        parametre.push(`%${hladat}%`, `%${hladat}%`);
    }

    sql += ` ORDER BY ${stlpec} ${smer}`;

    try {
        const [knihy] = await db.execute(sql, parametre);
        res.json(knihy);
    } catch (error) {
        console.error("Chyba pri načítaní kníh:", error.message);
        res.status(500).send("Knihy sa nepodarilo načítať z databázy.");
    }
});

app.post("/api/knihy", async (req, res) => {
    const { nazov, autor, rok, cena } = req.body;
    if (typeof nazov !== "string" || !nazov.trim() || nazov.length > 120
        || typeof autor !== "string" || !autor.trim() || autor.length > 150
        || !Number.isInteger(rok) || rok < 0 || rok > 65535
        || !Number.isFinite(cena) || cena < 0 || cena > 99999999.99) {
        return res.status(400).send("Vyplňte správne všetky polia.");
    }

    try {
        await db.execute(
            "INSERT INTO knihy (nazov, autor, rok, cena) VALUES (?, ?, ?, ?)",
            [nazov.trim(), autor.trim(), rok, cena]
        );
        res.status(201).send("Kniha bola pridaná.");
    } catch (error) {
        console.error("Chyba pri pridávaní knihy:", error.message);
        res.status(500).send("Knihu sa nepodarilo uložiť do databázy.");
    }
});

app.delete("/api/knihy/:id", async (req, res) => {
    try {
        const [result] = await db.execute("DELETE FROM knihy WHERE id = ?", [req.params.id]);
        if (result.affectedRows === 0) return res.sendStatus(404);
        res.send("Kniha bola vymazaná.");
    } catch (error) {
        console.error("Chyba pri mazaní knihy:", error.message);
        res.status(500).send("Knihu sa nepodarilo vymazať.");
    }
});

// Zmena ceny: k aktuálnej cene sa pripočíta suma z poľa #cena
// (záporná suma cenu zníži, ale cena nesmie klesnúť pod 0).
app.patch("/api/knihy/:id/cena", async (req, res) => {
    const cena = Number(req.body.cena);
    if (!Number.isFinite(cena) || Math.abs(cena) > 99999999.99) {
        return res.status(400).send("Zadajte platnú sumu.");
    }

    try {
        const [result] = await db.execute(
            "UPDATE knihy SET cena = cena + ? WHERE id = ? AND cena + ? >= 0",
            [cena, req.params.id, cena]
        );
        if (result.affectedRows === 0) {
            return res.status(400).send("Kniha neexistuje alebo by cena klesla pod 0.");
        }
        res.send("Cena bola zmenená.");
    } catch (error) {
        console.error("Chyba pri zmene ceny:", error.message);
        res.status(500).send("Cenu sa nepodarilo zmeniť.");
    }
});

app.put("/api/knihy/:id", async (req, res) => {
    const { nazov, autor, rok } = req.body;
    if (typeof nazov !== "string" || !nazov.trim() || nazov.length > 120
        || typeof autor !== "string" || !autor.trim() || autor.length > 150
        || !Number.isInteger(rok) || rok < 0 || rok > 65535) {
        return res.status(400).send("Neplatné údaje.");
    }

    try {
        const [vysledok] = await db.execute(
            "UPDATE knihy SET nazov = ?, autor = ?, rok = ? WHERE id = ?",
            [nazov.trim(), autor.trim(), rok, req.params.id]
        );
        if (!vysledok.affectedRows) return res.sendStatus(404);
        res.send("Kniha bola upravená.");
    } catch (error) {
        console.error("Chyba pri úprave knihy:", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

/* ---------- Cvičenie 10: používatelia a prihlásenie ---------- */

// 2. Registrácia nového používateľa s hashovaním hesla
app.post("/api/pouzivatelia", async (req, res) => {
    const { meno, email, heslo } = req.body;

    if (typeof meno !== "string" || !meno.trim()
        || typeof email !== "string" || !email.trim()
        || typeof heslo !== "string" || !heslo) {
        return res.status(400).send("Vyplňte meno, e-mail aj heslo.");
    }
    if (meno.trim().length > 100 || email.trim().length > 150) {
        return res.status(400).send("Meno alebo e-mail je príliš dlhé.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).send("Zadajte platný e-mail.");
    }
    if (heslo.length < 6) {
        return res.status(400).send("Heslo musí mať aspoň 6 znakov.");
    }
    if (Buffer.byteLength(heslo) > 72) {
        return res.status(400).send("Heslo je príliš dlhé (bcrypt spracuje najviac 72 bajtov).");
    }

    try {
        // bcrypt sám pridá náhodnú soľ (salt); 10 = cost factor (počet kôl)
        const hesloHash = await bcrypt.hash(heslo, 10);
        await db.execute(
            "INSERT INTO pouzivatelia (meno, email, heslo_hash) VALUES (?, ?, ?)",
            [meno.trim(), email.trim(), hesloHash]
        );
        res.status(201).send("Používateľ bol úspešne zaregistrovaný.");
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).send("Používateľ s týmto e-mailom už existuje.");
        }
        console.error("Chyba pri registrácii:", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

// 3. Vymazanie používateľa podľa ID
app.delete("/api/pouzivatelia/:id", async (req, res) => {
    try {
        const [vysledok] = await db.execute(
            "DELETE FROM pouzivatelia WHERE id = ?",
            [req.params.id]
        );
        if (!vysledok.affectedRows) return res.sendStatus(404);
        res.send("Používateľ bol vymazaný.");
    } catch (error) {
        console.error("Chyba pri mazaní používateľa:", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

// 4. Overenie prihlasovacích údajov
app.post("/api/prihlasenie", async (req, res) => {
    const { email, heslo } = req.body;

    if (typeof email !== "string" || !email.trim()
        || typeof heslo !== "string" || !heslo) {
        return res.status(400).json({ sprava: "Zadajte e-mail aj heslo." });
    }

    try {
        const [vysledok] = await db.execute(
            "SELECT id, meno, email, heslo_hash FROM pouzivatelia WHERE email = ?",
            [email.trim()]
        );

        // Rovnaká správa pre neexistujúci e-mail aj zlé heslo –
        // útočník tak nezistí, ktoré e-maily sú v systéme zaregistrované.
        if (vysledok.length === 0) {
            return res.status(401).json({ sprava: "Nesprávny e-mail alebo heslo." });
        }

        const pouzivatel = vysledok[0];
        // Heslo nedešifrujeme – bcrypt.compare ho zahashuje s rovnakou soľou a porovná.
        const zhoda = await bcrypt.compare(heslo, pouzivatel.heslo_hash);
        if (!zhoda) {
            return res.status(401).json({ sprava: "Nesprávny e-mail alebo heslo." });
        }

        // Cvičenie 11: nastavenie bezpečnej cookie (JS cez document.cookie ju neprečíta)
        res.cookie("user_id", pouzivatel.id, {
            httpOnly: true,
            sameSite: "lax",
            maxAge: 3600000, // 1 hodina (v ms)
            path: "/"
        });

        res.json({
            sprava: "Prihlásenie úspešné.",
            pouzivatel: {
                id: pouzivatel.id,
                meno: pouzivatel.meno,
                email: pouzivatel.email
            }
        });
    } catch (error) {
        console.error("Chyba pri prihlásení:", error.message);
        res.status(500).json({ sprava: "Chyba SQL." });
    }
});

/* ---------- Cvičenie 11: stav prihlásenia cez HttpOnly cookie ---------- */

// Overenie aktuálne prihláseného používateľa zo serverovej cookie
app.get("/api/me", async (req, res) => {
    const userId = prihlasenyId(req);
    if (!userId) return res.status(401).json({ prihlaseny: false });

    try {
        const [vysledok] = await db.execute(
            "SELECT id, meno, email FROM pouzivatelia WHERE id = ?",
            [userId]
        );
        if (vysledok.length === 0) return res.status(401).json({ prihlaseny: false });
        res.json({ prihlaseny: true, pouzivatel: vysledok[0] });
    } catch (error) {
        console.error("Chyba pri overení prihlásenia:", error.message);
        res.status(401).json({ prihlaseny: false });
    }
});

// Odhlásenie – vymazanie cookie
app.post("/api/odhlasenie", (req, res) => {
    res.clearCookie("user_id", { path: "/" });
    res.json({ sprava: "Odhlásenie úspešné." });
});

/* ---------- Cvičenie 11: výpožičky (INSERT, UPDATE, DELETE) ---------- */

// Požičanie knihy (UPDATE počtu kusov + INSERT výpožičky).
// Oba príkazy bežia v transakcii – ak by INSERT zlyhal, ubratý kus sa vráti (ROLLBACK).
app.post("/api/vypozicky", async (req, res) => {
    const userId = prihlasenyId(req);
    if (!userId) return res.status(401).send("Pre výpožičku sa musíte prihlásiť.");

    const knihaId = Number(req.body.kniha_id);
    if (!Number.isInteger(knihaId)) return res.status(400).send("Neplatné ID knihy.");

    let spojenie;
    try {
        spojenie = await db.getConnection();
        await spojenie.beginTransaction();

        // Najprv znížime počet kusov, ak je kniha na sklade
        const [vysledok] = await spojenie.execute(
            "UPDATE knihy SET pocet_kusov = pocet_kusov - 1 WHERE id = ? AND pocet_kusov > 0",
            [knihaId]
        );
        if (vysledok.affectedRows === 0) {
            await spojenie.rollback();
            return res.status(400).send("Kniha nie je na sklade.");
        }

        await spojenie.execute(
            "INSERT INTO vypozicky (pouzivatel_id, kniha_id, datum_vypozicky) VALUES (?, ?, CURDATE())",
            [userId, knihaId]
        );
        await spojenie.commit();
        res.status(201).send("Kniha bola úspešne požičaná.");
    } catch (error) {
        if (spojenie) await spojenie.rollback().catch(() => {});
        console.error("Chyba pri požičaní knihy:", error.message);
        res.status(500).send("Chyba pri zápise výpožičky.");
    } finally {
        if (spojenie) spojenie.release();
    }
});

// Vrátenie knihy (UPDATE vypozicky + UPDATE knihy), tiež v transakcii
app.patch("/api/vypozicky/:id/vratit", async (req, res) => {
    const userId = prihlasenyId(req);
    if (!userId) return res.status(401).send("Nie ste prihlásený.");

    let spojenie;
    try {
        spojenie = await db.getConnection();
        await spojenie.beginTransaction();

        // FOR UPDATE zamkne riadok, aby sa tá istá kniha nedala vrátiť dvakrát naraz
        const [riadky] = await spojenie.execute(
            "SELECT kniha_id FROM vypozicky WHERE id = ? AND pouzivatel_id = ? AND vratena = FALSE FOR UPDATE",
            [req.params.id, userId]
        );
        if (riadky.length === 0) {
            await spojenie.rollback();
            return res.status(404).send("Aktívna výpožička neexistuje.");
        }

        const knihaId = riadky[0].kniha_id;
        await spojenie.execute("UPDATE vypozicky SET vratena = TRUE WHERE id = ?", [req.params.id]);
        await spojenie.execute("UPDATE knihy SET pocet_kusov = pocet_kusov + 1 WHERE id = ?", [knihaId]);
        await spojenie.commit();
        res.send("Kniha vrátená.");
    } catch (error) {
        if (spojenie) await spojenie.rollback().catch(() => {});
        console.error("Chyba pri vrátení knihy:", error.message);
        res.status(500).send("Chyba SQL.");
    } finally {
        if (spojenie) spojenie.release();
    }
});

// Vymazanie už vrátených výpožičiek prihláseného používateľa (DELETE)
app.delete("/api/vypozicky/vratene", async (req, res) => {
    const userId = prihlasenyId(req);
    if (!userId) return res.status(401).send("Nie ste prihlásený.");

    try {
        const [vysledok] = await db.execute(
            "DELETE FROM vypozicky WHERE pouzivatel_id = ? AND vratena = TRUE",
            [userId]
        );
        res.send(`Počet vymazaných záznamov: ${vysledok.affectedRows}`);
    } catch (error) {
        console.error("Chyba pri mazaní výpožičiek:", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

/* ---------- Cvičenie 11: modul Výstupy – pripravené SQL zostavy ---------- */

app.get("/api/vystupy/:typ", async (req, res) => {
    const typ = req.params.typ;
    let sql = "";
    let parametre = [];

    switch (typ) {
        case "lacne-dostupne":
            sql = `SELECT id, nazov, autor, cena, pocet_kusov
                FROM knihy
                WHERE pocet_kusov > 0 AND cena <= 15.00
                ORDER BY cena ASC`;
            break;

        case "tolkien-herbert":
            // Zátvorky okolo OR sú nutné, inak má AND vyššiu prioritu!
            sql = `SELECT id, nazov, autor, rok, cena
                FROM knihy
                WHERE (autor LIKE '%Tolkien%' OR autor LIKE '%Herbert%') AND rok > 1950
                ORDER BY rok ASC`;
            break;

        case "scifi-fantasy-obdobie":
            sql = `SELECT nazov, autor, kategoria, rok, cena
                FROM knihy
                WHERE kategoria IN ('Sci-Fi', 'Fantasy') AND rok BETWEEN 1935 AND 1985
                ORDER BY kategoria ASC, cena DESC`;
            break;

        case "rizikove-vypozicky":
            sql = `SELECT id, pouzivatel_id, kniha_id, datum_vypozicky, poznamka
                FROM vypozicky
                WHERE vratena = FALSE AND (poznamka IS NOT NULL OR datum_vypozicky < '2026-11-20')
                ORDER BY datum_vypozicky ASC`;
            break;

        case "moje-vypozicky": {
            const userId = prihlasenyId(req);
            if (!userId) {
                return res.status(401).send("Pre zobrazenie vašich výpožičiek sa prihláste.");
            }
            sql = `SELECT v.id AS vypozicka_id, k.nazov, k.autor, v.datum_vypozicky, v.vratena
                FROM vypozicky v
                JOIN knihy k ON v.kniha_id = k.id
                WHERE v.pouzivatel_id = ?
                ORDER BY v.vratena ASC, v.datum_vypozicky DESC`;
            parametre = [userId];
            break;
        }

        default:
            return res.status(400).send("Neznámy typ výstupu.");
    }

    try {
        const [riadky] = await db.execute(sql, parametre);
        res.json(riadky);
    } catch (error) {
        console.error("Chyba vo výstupe " + typ + ":", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

/* ---------- Cvičenie 10: zoznam používateľov ---------- */

// 1. Získanie zoznamu používateľov – vyberáme iba id, meno a email (hash hesla nikdy neposielame).
app.get("/api/pouzivatelia", async (req, res) => {
    try {
        const [pouzivatelia] = await db.execute(
            "SELECT id, meno, email FROM pouzivatelia ORDER BY id ASC"
        );
        res.json(pouzivatelia);
    } catch (error) {
        console.error("Chyba pri načítaní používateľov:", error.message);
        res.status(500).send("Chyba SQL.");
    }
});

// Vlastná stránka 404 – musí byť až za všetkými API endpointmi, ale pred app.listen.
app.use((req, res) => {
    res.status(404).sendFile(__dirname + "/404.html");
});

app.listen(port, () => {
    console.log(`WebLab beží na http://localhost:${port}`);
    db.getConnection()
        .then(connection => {
            console.log("Databáza je pripojená.");
            connection.release();
        })
        .catch(error => console.error("Databáza zatiaľ nie je dostupná:", error.message));
});