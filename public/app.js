// NoteBerryClub front-end. Talks to /api/* (server.js).
// If window.NB_DEMO is set (demo.html), it uses browser storage instead of a server.
const $ = s => document.querySelector(s);
const money = n => 'Rs ' + Number(n).toLocaleString('en-PK');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEMO = !!window.NB_DEMO;
const mem = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : (k in mem ? mem[k] : d); } catch { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

// ---------- API layer ----------
let adminKey = '';
const hdr = () => ({ 'Content-Type': 'application/json', 'x-admin-key': adminKey });
async function call(url, opts) {
  const r = await fetch(url, opts); const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.'); return d;
}
const api = {
  books: () => DEMO ? Promise.resolve(store.get('nb_books', window.NB_SEED)) : call('/api/books'),
  async order(o) {
    if (!DEMO) return call('/api/orders', { method: 'POST', headers: hdr(), body: JSON.stringify(o) });
    const books = store.get('nb_books', window.NB_SEED), orders = store.get('nb_orders', []), lines = [];
    for (const it of o.items) {
      const b = books.find(x => x.id === it.id);
      if (!b || b.stock < it.qty) throw new Error(`Not enough stock for "${b ? b.title : 'a book'}".`);
      lines.push({ id: b.id, title: b.title, price: b.price, qty: it.qty }); b.stock -= it.qty;
    }
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const delivery = o.payment === 'pickup' || subtotal >= 2000 ? 0 : 150;
    const order = { ...o, id: 'NB-' + (1001 + orders.length), items: lines, subtotal, delivery, total: subtotal + delivery, status: 'New', createdAt: new Date().toISOString() };
    orders.push(order); store.set('nb_orders', orders); store.set('nb_books', books); return order;
  },
  async login(pw) {
    adminKey = pw;
    if (DEMO) { if (pw !== 'noteberry123') throw new Error('Wrong admin password'); return; }
    await call('/api/orders', { headers: hdr() });
  },
  orders: () => DEMO ? Promise.resolve([...store.get('nb_orders', [])].reverse()) : call('/api/orders', { headers: hdr() }),
  async setStatus(id, status) {
    if (!DEMO) return call('/api/orders/' + id, { method: 'PATCH', headers: hdr(), body: JSON.stringify({ status }) });
    const o = store.get('nb_orders', []); o.find(x => x.id === id).status = status; store.set('nb_orders', o);
  },
  async addBook(b) {
    if (!DEMO) return call('/api/books', { method: 'POST', headers: hdr(), body: JSON.stringify(b) });
    const books = store.get('nb_books', window.NB_SEED); books.push({ ...b, id: 'b' + Date.now(), price: +b.price, stock: +b.stock || 1, featured: false }); store.set('nb_books', books);
  },
  async delBook(id) {
    if (!DEMO) return call('/api/books/' + id, { method: 'DELETE', headers: hdr() });
    store.set('nb_books', store.get('nb_books', window.NB_SEED).filter(b => b.id !== id));
  }
};

// ---------- State ----------
let books = [], cat = 'All', q = '';
let cart = store.get('nb_cart', []);
const saveCart = () => { store.set('nb_cart', cart); renderCart(); };
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); };

// ---------- Store ----------
const cover = (b, big) => `<div class="cover" style="--c:${esc(b.color)}"><h4>${esc(b.title)}</h4><small>${esc(b.author || 'NoteBerryClub')}</small></div>`;

function renderShop() {
  const cats = ['All', ...new Set(books.map(b => b.category))];
  $('#chips').innerHTML = cats.map(c => `<button class="chip" aria-pressed="${c === cat}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  const list = books.filter(b => (cat === 'All' || b.category === cat) && (b.title + ' ' + b.author).toLowerCase().includes(q));
  $('#grid').innerHTML = list.length ? list.map(b => `
    <article class="card">${cover(b)}
      <h3>${esc(b.title)}</h3>
      <div class="meta">${esc(b.category)}${b.author ? ' · ' + esc(b.author) : ''}</div>
      <div class="meta">${esc(b.desc)}</div>
      ${b.stock > 0 && b.stock <= 2 ? `<div class="low">Only ${b.stock} left</div>` : ''}
      <div class="row"><span class="price">${money(b.price)}</span>
      <button class="btn" data-add="${b.id}" ${b.stock < 1 ? 'disabled' : ''}>${b.stock < 1 ? 'Sold out' : 'Add to cart'}</button></div>
    </article>`).join('') : '<p class="empty">No books match your search. Try another title or category.</p>';
  $('#heroStack').innerHTML = books.filter(b => b.featured).slice(0, 3).map(cover).join('');
}

function totals(payment) {
  const subtotal = cart.reduce((s, i) => { const b = books.find(x => x.id === i.id); return s + (b ? b.price * i.qty : 0); }, 0);
  const delivery = !subtotal || payment === 'pickup' || subtotal >= 2000 ? 0 : 150;
  return { subtotal, delivery, total: subtotal + delivery };
}

function renderCart() {
  cart = cart.filter(i => books.find(b => b.id === i.id));
  $('#cartCount').textContent = cart.reduce((s, i) => s + i.qty, 0);
  $('#cartItems').innerHTML = cart.length ? cart.map(i => {
    const b = books.find(x => x.id === i.id);
    return `<div class="line"><b>${esc(b.title)}</b><span>${money(b.price * i.qty)}</span>
      <div class="qty"><button data-dec="${b.id}" aria-label="Fewer">−</button>${i.qty}<button data-inc="${b.id}" aria-label="More">+</button></div>
      <button class="del" data-rm="${b.id}">Remove</button></div>`;
  }).join('') : '<p class="empty">Your cart is empty. Add a book from the shop.</p>';
  const t = totals('cod');
  $('#cartFoot').innerHTML = cart.length ? `<div class="totals"><div><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
    <div><span>Delivery</span><span>${t.delivery ? money(t.delivery) : 'Free'}</span></div>
    <div><b>Total</b><b>${money(t.total)}</b></div><button class="btn" id="goCheckout">Checkout</button></div>` : '';
}

const openCart = on => { $('#drawer').hidden = !on; $('#scrim').hidden = !on; };

document.addEventListener('click', e => {
  const t = e.target;
  if (t.dataset.cat) { cat = t.dataset.cat; renderShop(); }
  if (t.dataset.add) {
    const b = books.find(x => x.id === t.dataset.add), it = cart.find(i => i.id === b.id);
    if (it && it.qty >= b.stock) return toast('That is all we have in stock.');
    it ? it.qty++ : cart.push({ id: b.id, qty: 1 }); saveCart(); toast('Added to cart');
  }
  if (t.dataset.inc) { const i = cart.find(x => x.id === t.dataset.inc), b = books.find(x => x.id === i.id); if (i.qty < b.stock) i.qty++; else toast('That is all we have in stock.'); saveCart(); }
  if (t.dataset.dec) { const i = cart.find(x => x.id === t.dataset.dec); i.qty--; cart = cart.filter(x => x.qty > 0); saveCart(); }
  if (t.dataset.rm) { cart = cart.filter(x => x.id !== t.dataset.rm); saveCart(); }
  if (t.id === 'cartBtn') openCart(true);
  if (t.id === 'closeCart' || t.id === 'scrim') openCart(false);
  if (t.id === 'goCheckout') { openCart(false); $('#coError').textContent = ''; updateSummary(); $('#checkout').showModal(); }
  if (t.id === 'coCancel') $('#checkout').close();
  if (t.id === 'doneClose') $('#done').close();
});
$('#search').addEventListener('input', e => { q = e.target.value.toLowerCase().trim(); renderShop(); });

// ---------- Checkout ----------
const form = $('#checkoutForm');
function updateSummary() {
  const p = form.payment.value, t = totals(p);
  $('#addrLabel').hidden = p === 'pickup';
  $('#coSummary').textContent = `${cart.reduce((s, i) => s + i.qty, 0)} item(s) · Delivery ${t.delivery ? money(t.delivery) : 'free'} · Total ${money(t.total)}`;
}
form.addEventListener('change', updateSummary);
form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(form), btn = $('#coSubmit');
  const phone = f.get('phone').replace(/[\s-]/g, '');
  if (!/^\+?\d{10,14}$/.test(phone)) return $('#coError').textContent = 'Enter a valid phone number, for example 0300 1234567.';
  if (f.get('payment') !== 'pickup' && !f.get('address').trim()) return $('#coError').textContent = 'Enter your delivery address.';
  btn.disabled = true; btn.textContent = 'Placing order…';
  try {
    const o = await api.order({ name: f.get('name'), phone, city: f.get('city'), address: f.get('address'), payment: f.get('payment'), note: f.get('note'), items: cart });
    cart = []; saveCart(); form.reset(); $('#checkout').close();
    const how = { cod: 'Pay cash when your books arrive.', transfer: 'We will message you the bank / SadaPay details to complete payment.', pickup: 'Collect your order at Shamsabad Metro Station. We will message you when it is ready.' }[o.payment];
    $('#doneBody').innerHTML = `<h3>Order ${esc(o.id)} placed</h3><p>Thank you, ${esc(o.name)}. We will contact you on ${esc(o.phone)} to confirm.</p><p>${how}</p><p><b>Total: ${money(o.total)}</b></p>`;
    $('#done').showModal(); books = await api.books(); renderShop();
  } catch (err) { $('#coError').textContent = err.message; }
  btn.disabled = false; btn.textContent = 'Place order';
});

// ---------- Admin ----------
const STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
const payName = { cod: 'Cash on delivery', transfer: 'Transfer', pickup: 'Pickup' };
function adminLogin() {
  $('#admin').innerHTML = `<h2>Admin</h2><form id="loginForm" style="max-width:320px"><label>Admin password<input type="password" id="pw" required autocomplete="current-password"></label>
    <p id="loginErr" class="error" role="alert"></p><button class="btn">Log in</button>${DEMO ? '<p class="small">Demo password: noteberry123</p>' : ''}</form>`;
  $('#loginForm').onsubmit = async e => { e.preventDefault(); try { await api.login($('#pw').value); adminPanel('orders'); } catch (err) { $('#loginErr').textContent = err.message; } };
}
async function adminPanel(tab) {
  const [orders, bks] = await Promise.all([api.orders(), api.books()]);
  const ordersHtml = orders.length ? `<div class="tbl"><table><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr>${orders.map(o => `
    <tr><td><b>${esc(o.id)}</b><br><span class="small">${new Date(o.createdAt).toLocaleString()}</span></td>
    <td>${esc(o.name)}<br>${esc(o.phone)}<br><span class="small">${esc(o.address)} ${esc(o.city)}</span>${o.note ? `<br><i class="small">${esc(o.note)}</i>` : ''}</td>
    <td>${o.items.map(i => `${esc(i.title)} × ${i.qty}`).join('<br>')}</td>
    <td>${money(o.total)}<br><span class="small">${payName[o.payment] || ''}</span></td>
    <td><select data-status="${esc(o.id)}">${STATUSES.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</table></div>`
    : '<p class="empty">No orders yet. New orders will appear here.</p>';
  const booksHtml = `<form id="addBook" class="adm-form">
    <input name="title" placeholder="Title" required><input name="author" placeholder="Author (optional)">
    <input name="category" placeholder="Category" list="cats" value="Novels"><datalist id="cats">${[...new Set(bks.map(b => b.category))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <input name="price" type="number" min="1" placeholder="Price (Rs)" required><input name="stock" type="number" min="0" placeholder="Stock" value="1">
    <input name="color" type="color" value="#7a1f4b" aria-label="Cover colour"><input name="desc" placeholder="Short description"><button class="btn">Add book</button></form>
    <div class="tbl"><table><tr><th>Title</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr>${bks.map(b => `<tr><td>${esc(b.title)}</td><td>${esc(b.category)}</td><td>${money(b.price)}</td><td>${b.stock}</td><td><button class="del" data-delbook="${b.id}">Delete</button></td></tr>`).join('')}</table></div>`;
  $('#admin').innerHTML = `<h2>Admin</h2><div class="tabs"><button class="chip" aria-pressed="${tab === 'orders'}" data-tab="orders">Orders (${orders.length})</button><button class="chip" aria-pressed="${tab === 'books'}" data-tab="books">Books (${bks.length})</button></div>${tab === 'orders' ? ordersHtml : booksHtml}`;
  $('#admin').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => adminPanel(b.dataset.tab));
  $('#admin').querySelectorAll('[data-status]').forEach(s => s.onchange = async () => { await api.setStatus(s.dataset.status, s.value); toast('Status updated'); });
  $('#admin').querySelectorAll('[data-delbook]').forEach(b => b.onclick = async () => { if (confirm('Delete this book?')) { await api.delBook(b.dataset.delbook); books = await api.books(); renderShop(); adminPanel('books'); } });
  const ab = $('#addBook');
  if (ab) ab.onsubmit = async e => { e.preventDefault(); try { await api.addBook(Object.fromEntries(new FormData(ab))); books = await api.books(); renderShop(); toast('Book added'); adminPanel('books'); } catch (err) { toast(err.message); } };
}

// ---------- Routing ----------
function route() {
  const isAdmin = location.hash === '#admin';
  $('#store').hidden = isAdmin; $('#admin').hidden = !isAdmin;
  if (isAdmin) adminKey ? adminPanel('orders') : adminLogin();
  else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

(async function init() {
  try { books = await api.books(); } catch { $('#grid').innerHTML = '<p class="empty">Could not load books. Make sure the server is running (npm start).</p>'; }
  renderShop(); renderCart(); route();
})();
