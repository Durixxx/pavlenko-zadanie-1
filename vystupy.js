// Cvičenie 11: modul Výstupy – univerzálna tabuľka pre SQL zostavy zo servera.
// Cez Live Server (iný port) posielame požiadavky na Node server na porte 3000.
const API = location.port === "3000" ? "" : `http://${location.hostname || "localhost"}:3000`;

const infoEl = document.getElementById("vystupInfo");
const theadEl = document.getElementById("vystupHead");
const tbodyEl = document.getElementById("vystupBody");
const vymazatVrateneBtn = document.getElementById("vymazatVrateneBtn");

let aktualnaZostava = null;

async function nacitajVystup(typ, nazovZostavy) {
    // Uloženie posledného výstupu do localStorage
    localStorage.setItem("poslednyVystup", JSON.stringify({ typ, nazovZostavy }));
    aktualnaZostava = { typ, nazovZostavy };
    vymazatVrateneBtn.hidden = typ !== "moje-vypozicky";

    theadEl.replaceChildren();
    tbodyEl.replaceChildren();

    let data;
    try {
        // credentials: "include" – pri zostave 5 server potrebuje cookie user_id
        const odpoved = await fetch(`${API}/api/vystupy/${encodeURIComponent(typ)}`, { credentials: "include" });
        if (!odpoved.ok) {
            infoEl.textContent = await odpoved.text() || `Chyba servera (${odpoved.status})`;
            vymazatVrateneBtn.hidden = true;
            return;
        }
        data = await odpoved.json();
    } catch (error) {
        infoEl.textContent = `Zostavu sa nepodarilo načítať – beží Node server? (${error.message})`;
        return;
    }

    infoEl.textContent = `Zostava: ${nazovZostavy} | Počet záznamov: ${data.length}`;
    if (data.length === 0) return;

    // Automatické vytvorenie hlavičky podľa stĺpcov zo SELECTu
    const stlpce = Object.keys(data[0]);
    const trHead = document.createElement("tr");
    stlpce.forEach(stlpec => {
        const th = document.createElement("th");
        th.textContent = stlpec;
        trHead.appendChild(th);
    });
    if (typ === "moje-vypozicky") {
        const th = document.createElement("th");
        th.textContent = "akcia";
        trHead.appendChild(th);
    }
    theadEl.appendChild(trHead);

    // Vykreslenie jednotlivých riadkov
    data.forEach(riadok => {
        const tr = document.createElement("tr");
        stlpce.forEach(stlpec => {
            const td = document.createElement("td");
            td.textContent = riadok[stlpec] === null ? "NULL" : riadok[stlpec];
            tr.appendChild(td);
        });
        if (typ === "moje-vypozicky") tr.appendChild(bunkaVratit(riadok));
        tbodyEl.appendChild(tr);
    });
}

// Bonus: tlačidlo „Vrátiť“ pri nevrátenej výpožičke (PATCH /api/vypozicky/:id/vratit)
function bunkaVratit(riadok) {
    const td = document.createElement("td");
    if (Number(riadok.vratena) === 1) {
        td.textContent = "vrátená";
        return td;
    }
    const vratitBtn = document.createElement("button");
    vratitBtn.type = "button";
    vratitBtn.textContent = "Vrátiť";
    vratitBtn.onclick = async () => {
        const odpoved = await fetch(`${API}/api/vypozicky/${encodeURIComponent(riadok.vypozicka_id)}/vratit`, {
            method: "PATCH",
            credentials: "include"
        });
        alert(await odpoved.text());
        nacitajVystup(aktualnaZostava.typ, aktualnaZostava.nazovZostavy);
    };
    td.appendChild(vratitBtn);
    return td;
}

// Bonus: DELETE /api/vypozicky/vratene – vymaže vrátené výpožičky prihláseného používateľa
vymazatVrateneBtn.addEventListener("click", async () => {
    if (!window.confirm("Naozaj vymazať všetky vaše vrátené výpožičky?")) return;
    const odpoved = await fetch(`${API}/api/vypozicky/vratene`, { method: "DELETE", credentials: "include" });
    alert(await odpoved.text());
    nacitajVystup(aktualnaZostava.typ, aktualnaZostava.nazovZostavy);
});

// Priradenie udalostí tlačidlám
document.querySelectorAll("#vystupyTlacidla button").forEach(btn => {
    btn.addEventListener("click", () => {
        nacitajVystup(btn.dataset.typ, btn.textContent);
    });
});

// Po obnovení stránky automaticky načítame poslednú otvorenú zostavu z localStorage
const ulozenyVystup = localStorage.getItem("poslednyVystup");
if (ulozenyVystup) {
    try {
        const { typ, nazovZostavy } = JSON.parse(ulozenyVystup);
        nacitajVystup(typ, nazovZostavy);
    } catch {
        localStorage.removeItem("poslednyVystup");
    }
}
