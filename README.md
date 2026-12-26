# FOLIO — Biblioteca personale

Applicazione Angular standalone + SQLite (sql.js/WebAssembly), progettata per GitHub Pages.

## Avvio locale

```bash
npm ci
npm start
```

Apri http://localhost:4200.

## Pubblicazione su GitHub Pages

1. Crea un repository GitHub (es. `folio`) e carica il contenuto della cartella del progetto nella root.
2. In Settings → Pages → Build and deployment scegli **GitHub Actions**.
3. Esegui il workflow `Deploy Folio to GitHub Pages` oppure fai push sul branch `main`.
4. Apri `https://TUO-USERNAME.github.io/folio/`.

## Login e privacy

- Al primo accesso crea una password di almeno 12 caratteri. Non esiste un account remoto o un server di autenticazione.
- L'archivio SQLite viene cifrato prima di essere salvato in IndexedDB con AES-256-GCM, chiave derivata tramite PBKDF2-SHA-256 (600.000 iterazioni), salt casuale e IV casuale per ogni scrittura. La chiave resta in memoria durante l'accesso; dopo la ricarica o il blocco serve la password.
- Se esiste già una biblioteca non cifrata sullo stesso sito, al primo accesso viene migrata nel nuovo formato. Non cancellare i dati del browser prima di aver fatto un backup.
- Il backup predefinito è un file cifrato .folio. Per importarlo inserisci la password usata al momento dell'esportazione; puoi farlo in un altro dispositivo. È possibile esportare/importare anche SQLite .sqlite, ma il file in chiaro NON è protetto dalla password.
- Non c'è sincronizzazione automatica tra dispositivi. Nessun recupero password: conserva password e backup. Evita modifiche simultanee da più schede.
- L'applicazione è un sito statico: il codice può essere pubblico, i dati no. Non inserire mai backup, credenziali o appunti nel repository. La cifratura non difende da un dispositivo compromesso o da codice dell'app alterato.
- WebAssembly e font DM Sans / Playfair Display sono distribuiti con il sito; non richiedono CDN esterni. HTTPS è necessario, eccetto localhost. Le copertine da URL sono risorse esterne.

## Funzioni

- Dashboard con statistiche e comodino delle letture in corso.
- Libreria con ricerca per titolo/autore/genere e filtri per stato.
- Inserimento, modifica ed eliminazione di libri; copertine via URL, pagine, rating, preferiti, impressioni.
- Annotazioni per libro (note, citazioni, riflessioni, personaggi) e diario globale.
- Esportazione e importazione del database SQLite.

## Note tecniche

Le versioni sono bloccate in package-lock.json; usa Node.js 22 e `npm ci`. Non includere dati sensibili nel repository: i backup sono personali. Il progetto non include autenticazione né sincronizzazione cloud.
