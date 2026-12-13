// NoteBerryClub - tiny full-stack book store (Express + JSON files)
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'noteberry123';
const DB = path.join(__dirname, 'data');

const read = f => { try { return JSON.parse(fs.readFileSync(path.join(DB, f), 'utf8')); } catch { return []; } };
const write = (f, d) => fs.writeFileSync(path.join(DB, f), JSON.stringify(d, null, 2));
const clean = (s, n = 200) => String(s ?? '').trim().slice(0, n);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const admin = (req, res, next) =>
  req.get('x-admin-key') === ADMIN_PASSWORD ? next() : res.status(401).json({ error: 'Wrong admin password' });

// ---- Public API ----
app.get('/api/books', (req, res) => res.json(read('books.json')));

app.post('/api/orders', (req, res) => {
  const { name, phone, address, city, payment, note, items } = req.body || {};
  if (!clean(name) || !clean(phone) || !Array.isArray(items) || !items.length)
    return res.status(400).json({ error: 'Name, phone and at least one book are required.' });
  if (payment !== 'pickup' && !clean(address)) return res.status(400).json({ error: 'Delivery address is required.' });

  const books = read('books.json');
  const lines = [];
  for (const it of items) {
    const b = books.find(x => x.id === it.id);
    const qty = Math.max(1, parseInt(it.qty, 10) || 1);
    if (!b) return res.status(400).json({ error: 'A book in your cart no longer exists.' });
    if (b.stock < qty) return res.status(400).json({ error: `Only ${b.stock} copy left of "${b.title}".` });
    lines.push({ id: b.id, title: b.title, price: b.price, qty });
  }
  lines.forEach(l => { books.find(b => b.id === l.id).stock -= l.qty; });
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const delivery = payment === 'pickup' || subtotal >= 2000 ? 0 : 150;
  const orders = read('orders.json');
  const order = {
    id: 'NB-' + String(orders.length + 1001),
    name: clean(name, 80), phone: clean(phone, 30), address: clean(address, 250), city: clean(city, 60),
    payment: ['cod', 'transfer', 'pickup'].includes(payment) ? payment : 'cod',
    note: clean(note, 300), items: lines, subtotal, delivery, total: subtotal + delivery,
    status: 'New', createdAt: new Date().toISOString()
  };
  orders.push(order);
  write('orders.json', orders);
  write('books.json', books);
  res.json(order);
});

// ---- Admin API ----
app.get('/api/orders', admin, (req, res) => res.json(read('orders.json').reverse()));

app.patch('/api/orders/:id', admin, (req, res) => {
  const orders = read('orders.json');
  const o = orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  o.status = clean(req.body.status, 20) || o.status;
  write('orders.json', orders);
  res.json(o);
});

app.post('/api/books', admin, (req, res) => {
  const b = req.body || {};
  if (!clean(b.title) || !(+b.price > 0)) return res.status(400).json({ error: 'Title and price are required.' });
  const books = read('books.json');
  const book = {
    id: 'b' + Date.now(), title: clean(b.title, 120), author: clean(b.author, 80),
    category: clean(b.category, 40) || 'Novels', price: Math.round(+b.price), stock: Math.max(0, parseInt(b.stock, 10) || 1),
    desc: clean(b.desc, 400), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#7a1f4b', featured: false
  };
  books.push(book);
  write('books.json', books);
  res.json(book);
});

app.delete('/api/books/:id', admin, (req, res) => {
  write('books.json', read('books.json').filter(b => b.id !== req.params.id));
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`NoteBerryClub running at http://localhost:${PORT}  (admin: http://localhost:${PORT}/#admin)`));
