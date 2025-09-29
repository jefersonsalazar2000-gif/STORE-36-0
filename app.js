// app.js — MEGA STORE 360
// 1) Configura Firebase (para sincronizar datos entre web y teléfono)
//    - Crea un proyecto en https://console.firebase.google.com
//    - Habilita Firestore en modo producción
//    - Reemplaza firebaseConfig abajo
//    - Opcional: configura reglas para seguridad por dominio
const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_AUTH_DOMAIN",
  projectId: "TU_PROJECT_ID",
  storageBucket: "TU_BUCKET",
  messagingSenderId: "TU_SENDER",
  appId: "TU_APP_ID"
};

let db = null;
try {
  if (firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId) {
    const app = firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    console.log("Firestore habilitado");
  } else {
    console.warn("Firestore no configurado. Usando localStorage (no sincroniza entre dispositivos).");
  }
} catch (e) {
  console.warn("Error inicializando Firebase. Usando localStorage.", e);
}

const qs = (sel) => document.querySelector(sel);
const elCatalog = qs('#catalog');
const elSearch = qs('#q');
const elBtnSearch = qs('#btnSearch');
const elBtnAdmin = qs('#btnAdmin');
const elAdminPanel = qs('#adminPanel');
const elAdminKey = qs('#adminKey');
const elLoginAdmin = qs('#loginAdmin');
const elLogoutAdmin = qs('#logoutAdmin');
const elCrud = qs('#crud');

// CRUD inputs
const elId = qs('#pId');
const elTitle = qs('#pTitle');
const elPrice = qs('#pPrice');
const elImg = qs('#pImg');
const elCat = qs('#pCat');
const elASIN = qs('#pASIN');
const elSave = qs('#saveProduct');
const elDelete = qs('#deleteProduct');
const elRefresh = qs('#refresh');

let isAdmin = false;

// Products helpers
const amazonUrl = (asin) => `https://www.amazon.com/dp/${asin}?tag=${window.AMAZON_TAG}`;

// Cache-bust images to force phones to fetch latest
const bust = (url) => {
  try {
    const u = new URL(url, location.href);
    u.searchParams.set('v', Date.now().toString());
    return u.toString();
  } catch {
    return url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now();
  }
}

// Local fallback storage
const LS_KEY = 'mega_store_360_products';
const lsGet = () => JSON.parse(localStorage.getItem(LS_KEY) || '[]');
const lsSet = (arr) => localStorage.setItem(LS_KEY, JSON.stringify(arr));

async function readProducts(queryText='') {
  if (db) {
    let ref = db.collection('products').orderBy('title');
    if (queryText) {
      // Simple client-side filter after fetch
      const snap = await ref.get();
      return snap.docs.map(d => ({id:d.id, ...d.data()})).filter(p => p.title.toLowerCase().includes(queryText.toLowerCase()));
    } else {
      const snap = await ref.get();
      return snap.docs.map(d => ({id:d.id, ...d.data()}));
    }
  } else {
    const all = lsGet();
    if (queryText) return all.filter(p => p.title.toLowerCase().includes(queryText.toLowerCase()));
    return all;
  }
}

async function upsertProduct(p) {
  // add cache-busting to image url so phones fetch latest
  if (p.img) p.img = bust(p.img);
  if (db) {
    if (p.id) {
      const {id, ...rest} = p;
      await db.collection('products').doc(id).set(rest, { merge: true });
      return id;
    } else {
      const doc = await db.collection('products').add(p);
      return doc.id;
    }
  } else {
    const all = lsGet();
    if (p.id) {
      const idx = all.findIndex(x => x.id === p.id);
      if (idx >= 0) { all[idx] = p; } else { all.push(p); }
    } else {
      p.id = Math.random().toString(36).slice(2);
      all.push(p);
    }
    lsSet(all);
    return p.id;
  }
}

async function deleteProduct(id) {
  if (!id) return;
  if (db) {
    await db.collection('products').doc(id).delete();
  } else {
    const all = lsGet().filter(p => p.id !== id);
    lsSet(all);
  }
}

function render(products) {
  elCatalog.innerHTML = '';
  if (!products.length) {
    elCatalog.innerHTML = `<div class="meta">No hay productos. Entra en Admin para agregar.</div>`;
    return;
  }
  for (const p of products) {
    const card = document.createElement('div');
    card.className = 'card';
    const img = document.createElement('img');
    img.className = 'thumb';
    img.loading = 'lazy';
    img.alt = p.title || 'Producto';
    img.src = p.img || 'icons/icon-192x192.png';
    // Force update if SW had old cache
    img.src = bust(img.src);

    const c = document.createElement('div');
    c.className = 'content';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = p.title || 'Producto sin título';
    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = p.price ? ('$' + Number(p.price).toFixed(2)) : '';
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = p.category || '';

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.textContent = 'Top';

    const btn = document.createElement('a');
    btn.className = 'amazon-btn';
    btn.href = p.asin ? amazonUrl(p.asin) : '#';
    btn.target = '_blank';
    btn.rel = 'noopener';
    btn.innerHTML = '<span>🛒</span> Ver en Amazon';

    c.appendChild(title);
    c.appendChild(price);
    c.appendChild(meta);
    c.appendChild(badge);
    c.appendChild(btn);

    card.appendChild(img);
    card.appendChild(c);
    elCatalog.appendChild(card);

    if (isAdmin) {
      card.addEventListener('click', () => {
        elId.value = p.id || '';
        elTitle.value = p.title || '';
        elPrice.value = p.price || '';
        elImg.value = p.img || '';
        elCat.value = p.category || '';
        elASIN.value = p.asin || '';
      });
    }
  }
}

async function refresh(query='') {
  const list = await readProducts(query);
  render(list);
}

// --- Admin ---
elBtnAdmin.addEventListener('click', () => {
  elAdminPanel.style.display = elAdminPanel.style.display === 'none' || !elAdminPanel.style.display ? 'block' : 'none';
});

elLoginAdmin.addEventListener('click', () => {
  if (elAdminKey.value === '360') {
    isAdmin = true;
    elCrud.classList.remove('hidden');
    elLogoutAdmin.classList.remove('hidden');
    elLoginAdmin.classList.add('hidden');
  } else {
    alert('Clave incorrecta');
  }
});

elLogoutAdmin.addEventListener('click', () => {
  isAdmin = false;
  elCrud.classList.add('hidden');
  elLogoutAdmin.classList.add('hidden');
  elLoginAdmin.classList.remove('hidden');
});

elSave.addEventListener('click', async () => {
  const obj = {
    id: elId.value.trim() || null,
    title: elTitle.value.trim(),
    price: parseFloat(elPrice.value || '0'),
    img: elImg.value.trim(),
    category: elCat.value.trim(),
    asin: elASIN.value.trim()
  };
  const id = await upsertProduct(obj);
  alert('Guardado: ' + id);
  await refresh();
});

elDelete.addEventListener('click', async () => {
  if (!elId.value) return alert('Pon un ID para eliminar.');
  await deleteProduct(elId.value.trim());
  alert('Eliminado.');
  elId.value = elTitle.value = elPrice.value = elImg.value = elCat.value = elASIN.value = '';
  await refresh();
});

elRefresh.addEventListener('click', () => refresh());

elBtnSearch.addEventListener('click', () => refresh(elSearch.value.trim()));
elSearch.addEventListener('keydown', (e) => { if (e.key === 'Enter') refresh(elSearch.value.trim()); });

// --- Install prompt (Android/Chrome) ---
let deferredPrompt = null;
const banner = document.getElementById('installBanner');
const installBtn = document.getElementById('installBtn');
const closeInstall = document.getElementById('closeInstall');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  banner.style.display = 'block';
});
installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    banner.style.display = 'none';
    deferredPrompt = null;
  }
});
closeInstall.addEventListener('click', () => banner.style.display = 'none');

// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('SW registrado', reg.scope);
      // Force update check
      if (reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'});
    } catch (e) {
      console.warn('SW fail', e);
    }
  });
}

// --- Initial demo data (only if empty) ---
const demo = [
  { title: 'Smartphone 5G 128GB', price: 55.29, category: 'Tecnología', asin: 'B0TECH001', img: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9' },
  { title: 'Auriculares Bluetooth ANC', price: 70.59, category: 'Tecnología', asin: 'B0TECH002', img: 'https://images.unsplash.com/photo-1518443755328-9f8e1f9f7f5b' },
  { title: 'Smartwatch Deportivo', price: 85.89, category: 'Tecnología', asin: 'B0TECH003', img: 'https://images.unsplash.com/photo-1519666213636-6f4d983f7a02' },
  { title: 'Cámara de Acción 4K', price: 101.19, category: 'Tecnología', asin: 'B0TECH004', img: 'https://images.unsplash.com/photo-1508898578281-774ac4893a54' },
  { title: 'Tablet 10.1" 64GB', price: 116.49, category: 'Tecnología', asin: 'B0TECH005', img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8' },
  { title: 'Teclado Mecánico RGB', price: 131.79, category: 'Tecnología', asin: 'B0TECH006', img: 'https://images.unsplash.com/photo-1515879218367-8466d910aaa4' },
  { title: 'Mouse Inalámbrico', price: 147.09, category: 'Tecnología', asin: 'B0TECH007', img: 'https://images.unsplash.com/photo-1587825140400-3b8c2e0dfe6f' },
  { title: 'Bocina Portátil IPX7', price: 162.39, category: 'Tecnología', asin: 'B0TECH008', img: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e' },
  { title: 'Cargador Rápido USB-C', price: 177.69, category: 'Tecnología', asin: 'B0TECH009', img: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b' },
  { title: 'Laptop Ultrabook 14"', price: 192.99, category: 'Tecnología', asin: 'B0TECH010', img: 'https://images.unsplash.com/photo-1555617117-08faf206f4d5' },
  { title: 'Monitor 27" 144Hz', price: 208.29, category: 'Tecnología', asin: 'B0TECH011', img: 'https://images.unsplash.com/photo-1527443224154-c4f2a9d6fd3b' },
  { title: 'SSD NVMe 1TB', price: 223.59, category: 'Tecnología', asin: 'B0TECH012', img: 'https://images.unsplash.com/photo-1517059224940-d4af9eec41e5' },
  { title: 'PC Gaming RTX', price: 238.89, category: 'Tecnología', asin: 'B0TECH013', img: 'https://images.unsplash.com/photo-1518770660439-4636190af475' },
  { title: 'Microfono USB', price: 254.19, category: 'Tecnología', asin: 'B0TECH014', img: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085' },
  { title: 'Hub USB-C 8-en-1', price: 269.49, category: 'Tecnología', asin: 'B0TECH015', img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8' },
  { title: 'Impresora Wi‑Fi', price: 284.79, category: 'Tecnología', asin: 'B0TECH016', img: 'https://images.unsplash.com/photo-1512496015851-a90fb38ba796' },
  { title: 'Base Enfriadora', price: 300.09, category: 'Tecnología', asin: 'B0TECH017', img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8' },
  { title: 'iPad Stylus', price: 315.39, category: 'Tecnología', asin: 'B0TECH018', img: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853' },
  { title: 'Webcam Full HD', price: 330.69, category: 'Tecnología', asin: 'B0TECH019', img: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8' },
  { title: 'Router Wi‑Fi 6', price: 345.99, category: 'Tecnología', asin: 'B0TECH020', img: 'https://images.unsplash.com/photo-1541807084-5c52b6b3adef' },
  { title: 'Aspiradora Inalámbrica', price: 27.69, category: 'Hogar', asin: 'B0HOME001', img: 'https://images.unsplash.com/photo-1503602642458-232111445657' },
  { title: 'Purificador de Aire HEPA', price: 35.39, category: 'Hogar', asin: 'B0HOME002', img: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4' },
  { title: 'Freidora de Aire 5L', price: 43.09, category: 'Hogar', asin: 'B0HOME003', img: 'https://images.unsplash.com/photo-1501045661006-fcebe0257c3f' },
  { title: 'Cafetera Automática', price: 50.79, category: 'Hogar', asin: 'B0HOME004', img: 'https://images.unsplash.com/photo-1493666438817-866a91353ca9' },
  { title: 'Lámpara LED Smart', price: 58.49, category: 'Hogar', asin: 'B0HOME005', img: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4' },
  { title: 'Sábanas Microfibra', price: 66.19, category: 'Hogar', asin: 'B0HOME006', img: 'https://images.unsplash.com/photo-1503596476-1c9f4fe17519' },
  { title: 'Set de Ollas 10p', price: 73.89, category: 'Hogar', asin: 'B0HOME007', img: 'https://images.unsplash.com/photo-1503602642458-232111445657' },
  { title: 'Robot Trapeador', price: 81.59, category: 'Hogar', asin: 'B0HOME008', img: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4' },
  { title: 'Filtro de Agua', price: 89.29, category: 'Hogar', asin: 'B0HOME009', img: 'https://images.unsplash.com/photo-1519710164239-da123dc03ef4' },
  { title: 'Planchador a Vapor', price: 96.99, category: 'Hogar', asin: 'B0HOME010', img: 'https://images.unsplash.com/photo-1503602642458-232111445657' },
  { title: 'Cojín Ortopédico', price: 104.69, category: 'Hogar', asin: 'B0HOME011', img: 'https://images.unsplash.com/photo-1499955085172-a104c9463ece' },
  { title: 'Tostadora 4 Rebanadas', price: 112.39, category: 'Hogar', asin: 'B0HOME012', img: 'https://images.unsplash.com/photo-1501045661006-fcebe0257c3f' },
  { title: 'Organizador Modular', price: 120.09, category: 'Hogar', asin: 'B0HOME013', img: 'https://images.unsplash.com/photo-1493666438817-866a91353ca9' },
  { title: 'Cortina Blackout', price: 127.79, category: 'Hogar', asin: 'B0HOME014', img: 'https://images.unsplash.com/photo-1501045661006-fcebe0257c3f' },
  { title: 'Humidificador Ultrasónico', price: 135.49, category: 'Hogar', asin: 'B0HOME015', img: 'https://images.unsplash.com/photo-1499955085172-a104c9463ece' },
  { title: 'Collar Ajustable Perros', price: 14.89, category: 'Mascotas', asin: 'B0PETS001', img: 'https://images.unsplash.com/photo-1558944351-c8f1a1035f48' },
  { title: 'Arnés Antitirones', price: 19.79, category: 'Mascotas', asin: 'B0PETS002', img: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b' },
  { title: 'Cama Ortopédica Mascotas', price: 24.69, category: 'Mascotas', asin: 'B0PETS003', img: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5' },
  { title: 'Dispensador Automático Comida', price: 29.59, category: 'Mascotas', asin: 'B0PETS004', img: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1' },
  { title: 'Fuente de Agua Gatos', price: 34.49, category: 'Mascotas', asin: 'B0PETS005', img: 'https://images.unsplash.com/photo-1530281700549-e82e7bf110d6' },
  { title: 'Kit Higiene Canina', price: 39.39, category: 'Mascotas', asin: 'B0PETS006', img: 'https://images.unsplash.com/photo-1543852786-1cf6624b9987' },
  { title: 'Cortaúñas Mascotas', price: 44.29, category: 'Mascotas', asin: 'B0PETS007', img: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1' },
  { title: 'Juguete Interactivo', price: 49.19, category: 'Mascotas', asin: 'B0PETS008', img: 'https://images.unsplash.com/photo-1537151608828-ea2b11777ee0' },
  { title: 'Transportín Plegable', price: 54.09, category: 'Mascotas', asin: 'B0PETS009', img: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1' },
  { title: 'Rascador para Gatos', price: 58.99, category: 'Mascotas', asin: 'B0PETS010', img: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b' },
  { title: 'Champú Hipoalergénico', price: 63.89, category: 'Mascotas', asin: 'B0PETS011', img: 'https://images.unsplash.com/photo-1543852786-1cf6624b9987' },
  { title: 'Pañales Entrenamiento', price: 68.79, category: 'Mascotas', asin: 'B0PETS012', img: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b' },
  { title: 'Snack Dental Canino', price: 73.69, category: 'Mascotas', asin: 'B0PETS013', img: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b' },
  { title: 'Bolsa de Transporte', price: 78.59, category: 'Mascotas', asin: 'B0PETS014', img: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1' },
  { title: 'Cepillo Deslanador', price: 83.49, category: 'Mascotas', asin: 'B0PETS015', img: 'https://images.unsplash.com/photo-1543852786-1cf6624b9987' }
];

(async () => {
  let current = await readProducts();
  if (!current.length) {
    for (const d of demo) {
      await upsertProduct({ ...d });
    }
  }
  await refresh();
})();
