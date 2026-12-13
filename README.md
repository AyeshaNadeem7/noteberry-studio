# NoteBerryClub: simple full-stack book store

Node.js + Express backend (data saved in JSON files) and a plain HTML/CSS/JS front end. No database to install.

## Run it
1. Install Node.js (version 18 or newer) from https://nodejs.org
2. In this folder run:
   ```
   npm install
   npm start
   ```
3. Open http://localhost:3000
4. Admin panel: http://localhost:3000/#admin (default password `noteberry123`)

Change the password: `ADMIN_PASSWORD=mysecret npm start` (Windows PowerShell: `$env:ADMIN_PASSWORD="mysecret"; npm start`).

## What it does
- Shop with search, categories and stock counts
- Cart and checkout (cash on delivery, bank/SadaPay transfer, pickup at Shamsabad Metro Station)
- Delivery Rs 150, free for orders of Rs 2,000 or more (edit in `server.js` and `public/app.js`)
- Server re-checks prices and stock on every order
- Admin: view orders, change order status, add and delete books

## Files
- `server.js`: API and server
- `data/books.json`, `data/orders.json`: your catalogue and orders
- `public/`: the website (`index.html`, `style.css`, `app.js`)

## Before going live
Prices are placeholders and two novels are marked "(sample)". Edit them in the admin panel or in `data/books.json`.
To put it online, deploy this folder to a Node host such as Render or Railway and set `ADMIN_PASSWORD`.
Note: some free hosts reset files on restart, so use a host with a persistent disk for `data/`.
