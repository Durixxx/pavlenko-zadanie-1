# WebLab: databáza kníh

## Požiadavky

- Node.js a npm
- MySQL Server

## Spustenie

1. V MySQL spustite `database.sql`, napríklad príkazom `mysql -u root -p < database.sql`.
   Databázu aj s ukážkovými knihami obnovíte z exportu: `mysql -u root -p < export-db/kniznica_db.sql`.
2. Skopírujte `.env.example` do `.env` a nastavte v ňom prihlasovacie údaje k MySQL.
3. V priečinku projektu spustite `npm install` a potom `npm start` (alebo `npm run dev` s automatickým reštartom).
4. Otvorte `http://localhost:3000/Index.html` alebo priamo `http://localhost:3000/katalog.html`.

Katalóg číta knihy z databázy. Na stránke „Správa kníh“ ich možno pridávať, upravovať, meniť cenu a mazať,
vyhľadávať podľa názvu alebo autora a zoraďovať podľa ľubovoľného stĺpca.

## Cvičenie 10: používatelia a prihlásenie

- `pouzivatelia.html` – registrácia používateľov a ich zoznam (s možnosťou vymazania).
- `prihlasenie.html` – prihlásenie e-mailom a heslom; prihlásený používateľ sa uloží do `sessionStorage`
  a jeho meno sa zobrazí aj na stránke „Správa kníh“.
- `registracia.html` (bonus) – samostatný registračný formulár: kontrola zhody hesiel, platnosti e-mailu
  a súhlasu so spracovaním údajov; po úspešnej registrácii presmeruje na prihlásenie.
- Heslá sa ukladajú do tabuľky `pouzivatelia` iba ako bcrypt hash (knižnica `bcryptjs`, cost factor 10).

Ukážkoví používatelia v exporte databázy (heslo `tajne123`): `jan.novak@example.com`, `eva.kovacova@example.com`.

## Cvičenie 11: cookies, localStorage, výpožičky a modul Výstupy

- **HttpOnly cookie:** po prihlásení server nastaví cookie `user_id` (`httpOnly`, `sameSite: lax`, 1 hodina).
  `GET /api/me` vráti prihláseného používateľa, `POST /api/odhlasenie` cookie vymaže.
  Stav prihlásenia a tlačidlo „Odhlásiť“ sú v topbare na každej stránke.
- **localStorage:** tmavý režim (`tema`) a posledná zostava v module Výstupy (`poslednyVystup`).
- **Výpožičky:** tabuľka `vypozicky`, stĺpce `pocet_kusov` a `kategoria` v `knihy` (príkazy v `cvicenie11.sql`).
  `POST /api/vypozicky` (tlačidlo „Požičať“ v Správe kníh), `PATCH /api/vypozicky/:id/vratit`,
  `DELETE /api/vypozicky/vratene` (tlačidlá „Vrátiť“ a „Vymazať vrátené“ pri zostave 5).
- **Modul Výstupy** (`vystupy.html`): 5 SQL zostáv cez `GET /api/vystupy/:typ`
  (AND, OR s zátvorkami, IN + BETWEEN, IS NOT NULL, JOIN s cookie).

Testovacie výpožičky patria používateľovi `jan.novak@example.com` (heslo `tajne123`).
