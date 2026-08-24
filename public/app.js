const result = document.querySelector('#flow-result');
let products = [];
let cart = [];
const money = (amount) => `$${amount.toFixed(2)}`;

async function request(url, options) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body;
}

async function loadProducts() {
  products = await request('/api/products');
  document.querySelector('#product-count').textContent = `${products.length} PRODUK`;
  document.querySelector('#products').innerHTML = products.map((item) => `<article class="product"><div class="swatch" style="background:${item.color}"></div><div><h3>${item.name}</h3><p>${item.category}</p></div><div class="product-foot"><span class="price">${money(item.price)}</span><button class="add" data-product="${item.id}">Tambah <b>+</b></button></div></article>`).join('');
  document.querySelectorAll('[data-product]').forEach((button) => button.addEventListener('click', () => addToCart(button.dataset.product)));
}

function addToCart(productId) {
  const existing = cart.find((item) => item.productId === productId);
  if (existing) existing.quantity += 1;
  else cart.push({ productId, quantity: 1 });
  renderCart();
  saveCart().catch((error) => { result.textContent = `Cart gagal · ${error.message}`; });
}

function renderCart() {
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce((sum, item) => sum + (products.find((product) => product.id === item.productId)?.price || 0) * item.quantity, 0);
  document.querySelector('#cart-count').textContent = `(${totalItems})`;
  document.querySelector('#cart-total').textContent = money(total);
  document.querySelector('#checkout').disabled = !cart.length;
  document.querySelector('#cart-items').innerHTML = cart.length ? cart.map((item) => { const product = products.find((entry) => entry.id === item.productId); return `<div class="cart-row"><span>${product.name} × ${item.quantity}</span><strong>${money(product.price * item.quantity)}</strong></div>`; }).join('') : 'Belum ada barang. Klik “Tambah” pada produk.';
}

async function saveCart() {
  const body = await request('/api/cart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cart }) });
  document.querySelector('#cart-id').textContent = body.id;
  result.textContent = `Cart dibuat · ${body.id}`;
}

document.querySelector('#checkout').addEventListener('click', () => {
  document.querySelector('#checkout-form').classList.remove('hidden');
  document.querySelector('#flow-title').textContent = 'Checkout';
  document.querySelector('#flow-copy').textContent = 'Sekarang buat order dari isi cart, lalu pilih metode pembayaran.';
});

document.querySelector('#pay').addEventListener('click', async () => {
  try {
    result.textContent = 'Membuat order...';
    const order = await request('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customer: document.querySelector('#customer-name').value, items: cart }) });
    result.textContent = `Order ${order.id} dibuat · ${money(order.total)}`;
    const paid = await request(`/api/orders/${order.id}/payment`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: document.querySelector('#payment-method').value }) });
    result.textContent = `Selesai · ${paid.id} · ${paid.status}`;
    document.querySelector('#flow-title').textContent = 'Pesanan selesai';
    document.querySelector('#flow-copy').textContent = 'Sekarang buka SigNoz dan cari trace order ini untuk melihat perjalanannya.';
    document.querySelector('.journey').innerHTML = '<span class="done">01 Produk</span><span class="done">02 Cart</span><span class="done">03 Checkout</span><span class="active">04 Selesai</span>';
  } catch (error) { result.textContent = `Gagal · ${error.message}`; }
});

document.querySelectorAll('[data-endpoint]').forEach((button) => button.addEventListener('click', async () => {
  result.textContent = 'Request berjalan...';
  const started = performance.now();
  try { const body = await request(button.dataset.endpoint); result.textContent = `${button.dataset.endpoint} · ${Math.round(performance.now() - started)}ms · ${body.status || body.error}`; }
  catch (error) { result.textContent = `${button.dataset.endpoint} · ${Math.round(performance.now() - started)}ms · ${error.message}`; }
}));

loadProducts().catch(() => { result.textContent = 'API unavailable. Start the server first.'; });