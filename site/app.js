/* Deu Régua — backend local.
   Port do server.js (Express) para o navegador. Mesma API (/api/...), mesmas regras de negócio.
   Os dados ficam no localStorage de cada visitante. */
const Backend = (() => {
  const LS_DB = 'deu_regua_db_v2', LS_SES = 'deu_regua_session_v2';
  const TZ = 'America/Sao_Paulo';
  const mem = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return mem[k] ?? null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { mem[k] = v; Backend.storageWarning = true; } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { delete mem[k]; } }
  };
  class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
  const fail = (s, m) => { throw new HttpError(s, m); };

  const nowIso = () => new Date().toISOString();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(16).slice(2) + Date.now().toString(16));
  const clean = (s, max = 500) => String(s ?? '').trim().slice(0, max);
  const num = (v, fb = null) => { if (v === '' || v == null) return fb; const n = Number(v); return Number.isFinite(n) ? n : fb; };
  const parseArray = v => Array.isArray(v) ? v.map(x => clean(x, 80)).filter(Boolean) : clean(v || '', 800).split(',').map(x => x.trim()).filter(Boolean);
  const normalize = s => clean(s, 1000).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const safeUser = u => { if (!u) return null; const { passwordHash, ...rest } = u; return rest; };
  const avg = vs => { const xs = vs.filter(v => Number.isFinite(Number(v))).map(Number); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; };
  const parseTime = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); if (!m) return null; const h = +m[1], mi = +m[2]; return h > 23 || mi > 59 ? null : h * 60 + mi; };
  const toTime = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const haversineKm = (a, b, c, d) => {
    const v = [a, b, c, d].map(x => (x === null || x === '' || x === undefined) ? NaN : Number(x));
    if (v.some(x => !Number.isFinite(x))) return null;
    const rad = x => x * Math.PI / 180, dLat = rad(v[2] - v[0]), dLon = rad(v[3] - v[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(v[0])) * Math.cos(rad(v[2])) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };
  const dateOnlyLocal = (ymd, hhmm) => {
    const [y, m, d] = String(ymd).split('-').map(Number); const mins = parseTime(hhmm);
    if (![y, m, d].every(Number.isFinite) || mins === null) return null;
    return new Date(`${ymd}T${toTime(mins)}:00-03:00`);
  };
  const spYMD = v => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(v));
  const hourSP = v => { try { return Number(new Intl.DateTimeFormat('en-US', { hour: '2-digit', hour12: false, timeZone: TZ }).format(new Date(v))) % 24; } catch (_) { return new Date(v).getUTCHours(); } };

  async function hashPw(pw) {
    const s = 'deu-regua::' + pw;
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (_) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16); }
  }

  /* ---------- seed ---------- */
  async function createSeed() {
    const hash = await hashPw('demo123');
    const I = () => uid();
    const adminId = I(), clientId = I(), ownerId = I(), owner2Id = I();
    const extra = ['Ana Beatriz', 'Bruno Freitas', 'Carlos Henrique', 'Diego Alves', 'Elisa Martins'].map(n => ({ id: I(), name: n }));
    const sh = [I(), I(), I(), I(), I(), I()];
    const bb = [I(), I(), I(), I(), I(), I(), I()];
    const ss = Array.from({ length: 13 }, I);
    const blankProfile = { favoriteShopIds: [], favoriteBarberIds: [], preferredCuts: [], preferredAmbience: [] };
    const cp = { lat: null, lng: null, locationName: '', favoriteShopIds: [], favoriteBarberIds: [], preferredCuts: [], preferredAmbience: [], priceMin: 0, priceMax: 100 };
    const users = [
      { id: adminId, name: 'Admin Deu Régua', email: 'admin@deuregua.app', passwordHash: hash, role: 'admin', phone: '', active: true, createdAt: nowIso(), profile: { ...cp, priceMax: 120 } },
      { id: clientId, name: 'Cliente Demo', email: 'cliente@deuregua.app', passwordHash: hash, role: 'customer', phone: '(31) 99999-1000', active: true, createdAt: nowIso(), profile: { lat: -19.9245, lng: -43.9352, locationName: 'Belo Horizonte, MG', favoriteShopIds: [sh[0]], favoriteBarberIds: [bb[0]], preferredCuts: ['Degradê', 'Freestyle'], preferredAmbience: ['Moderno'], priceMin: 0, priceMax: 60 } },
      { id: ownerId, name: 'Marcos Oliveira', email: 'barbearia@deuregua.app', passwordHash: hash, role: 'owner', phone: '(31) 98888-2000', active: true, createdAt: nowIso(), profile: { ...blankProfile } },
      { id: owner2Id, name: 'Rafael Costa', email: 'rafael@deuregua.app', passwordHash: hash, role: 'owner', phone: '(31) 97777-3000', active: true, createdAt: nowIso(), profile: { ...blankProfile } },
      ...extra.map((e, i) => ({ id: e.id, name: e.name, email: `${normalize(e.name).split(' ')[0]}@exemplo.com`, passwordHash: hash, role: 'customer', phone: '', active: true, createdAt: new Date(Date.now() - (40 - i * 6) * 86400000).toISOString(), profile: { ...cp } }))
    ];
    const S = (i, ownerId_, name, slug, description, address, zip, lat, lng, phone, amb, featured, plan, district) => ({ id: sh[i], ownerId: ownerId_, name, slug, description, address, city: 'Belo Horizonte', state: 'MG', district, zip, lat, lng, phone, ambienceStyles: amb, photo: `art:shop-${i + 1}`, featured, plan, active: true, createdAt: nowIso(), updatedAt: nowIso() });
    const shops = [
      S(0, ownerId, 'Régua 13 Barber', 'regua-13', 'Barbearia moderna com foco em degradê, freestyle e acabamento premium.', 'Rua dos Timbiras, 1450', '30140-061', -19.9270, -43.9385, '(31) 3333-1313', ['Moderno', 'Street', 'Descontraído'], true, 'professional', 'Funcionários'),
      S(1, owner2Id, 'Clássico BH', 'classico-bh', 'Experiência clássica, navalha, barba e cortes sociais em ambiente tranquilo.', 'Av. Brasil, 760', '30140-001', -19.9293, -43.9248, '(31) 3333-2020', ['Clássico', 'Tranquilo', 'Premium'], false, 'basic', 'Santa Efigênia'),
      S(2, null, 'Barber Lab Savassi', 'barber-lab', 'Cortes atuais, atendimento rápido e equipe especializada em tendências.', 'Rua Pernambuco, 980', '30130-151', -19.9346, -43.9321, '(31) 3333-3030', ['Moderno', 'Premium'], true, 'freemium', 'Savassi'),
      S(3, null, 'Navalha de Ouro', 'navalha-de-ouro', 'Navalha, toalha quente e barba desenhada por quem leva o ofício a sério.', 'Rua Grão Mogol, 312', '30315-290', -19.9330, -43.9420, '(31) 3333-4040', ['Clássico', 'Premium'], false, 'basic', 'Lourdes'),
      S(4, null, 'Street Cuts Pampulha', 'street-cuts', 'Freestyle, desenhos e cortes infantis com playlist alta e clima de rua.', 'Av. Otacílio Negrão de Lima, 2100', '31365-450', -19.8517, -43.9700, '(31) 3333-5050', ['Street', 'Descontraído', 'Moderno'], false, 'freemium', 'Pampulha'),
      S(5, null, 'Barbearia do Zé', 'barbearia-do-ze', 'Preço justo, corte social bem feito e papo bom desde 1998.', 'Rua Tamoios, 455', '30120-050', -19.9210, -43.9450, '(31) 3333-6060', ['Tranquilo', 'Clássico'], false, 'freemium', 'Centro')
    ];
    const def = { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '19:00' };
    const B = (i, shop, name, bio, spec, sch) => ({ id: bb[i], shopId: sh[shop], name, bio, specialties: spec, photo: `art:barber-${i + 1}`, schedule: sch || def, active: true, createdAt: nowIso() });
    const barbers = [
      B(0, 0, 'João Martins', 'Especialista em degradê e freestyle, com foco em acabamento e desenho.', ['Degradê', 'Freestyle', 'Americano']),
      B(1, 0, 'Lucas Reis', 'Cortes sociais, barba e visagismo masculino.', ['Social', 'Barba', 'Visagismo'], { days: [2, 3, 4, 5, 6], start: '10:00', end: '20:00' }),
      B(2, 1, 'André Lima', 'Barbearia tradicional com navalha e toalha quente.', ['Social', 'Barba', 'Clássico'], { days: [1, 2, 3, 4, 5, 6], start: '08:30', end: '18:00' }),
      B(3, 2, 'Caio Nunes', 'Tendências, degradê e corte infantil.', ['Degradê', 'Infantil', 'Americano']),
      B(4, 3, 'Thiago Prado', 'Barba desenhada na navalha e cortes de linha clássica.', ['Barba', 'Clássico', 'Social'], { days: [2, 3, 4, 5, 6], start: '09:00', end: '19:00' }),
      B(5, 4, 'Davi Santos', 'Freestyle, risquinhos e o melhor degradê kids da região.', ['Freestyle', 'Degradê', 'Infantil'], { days: [1, 2, 3, 4, 5, 6], start: '10:00', end: '20:00' }),
      B(6, 5, 'José Almeida', 'Quase trinta anos de tesoura. Corte social sem frescura.', ['Social', 'Barba', 'Clássico'], { days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '17:00' })
    ];
    const V = (i, shop, name, description, price, duration, styles) => ({ id: ss[i], shopId: sh[shop], name, description, price, duration, styles, active: true });
    const services = [
      V(0, 0, 'Corte Degradê', 'Degradê completo com acabamento.', 45, 45, ['Degradê', 'Americano']),
      V(1, 0, 'Corte + Barba', 'Combo completo.', 70, 75, ['Barba', 'Social']),
      V(2, 1, 'Corte Social', 'Corte clássico com tesoura e máquina.', 40, 40, ['Social', 'Clássico']),
      V(3, 1, 'Barba Premium', 'Navalha, toalha quente e finalização.', 35, 35, ['Barba']),
      V(4, 2, 'Freestyle', 'Corte moderno com desenho.', 55, 60, ['Freestyle', 'Degradê']),
      V(5, 2, 'Infantil', 'Atendimento infantil.', 35, 35, ['Infantil']),
      V(6, 3, 'Barba Completa', 'Toalha quente, navalha e hidratação.', 50, 45, ['Barba', 'Clássico']),
      V(7, 3, 'Corte Navalhado', 'Contornos e nuca na navalha.', 60, 60, ['Clássico', 'Social']),
      V(8, 4, 'Freestyle Art', 'Desenhos e risquinhos personalizados.', 50, 50, ['Freestyle', 'Degradê']),
      V(9, 4, 'Degradê Kids', 'Corte infantil com paciência de sobra.', 30, 30, ['Infantil', 'Degradê']),
      V(10, 5, 'Corte Social', 'Tesoura e máquina, sem pressa.', 30, 30, ['Social', 'Clássico']),
      V(11, 5, 'Barba', 'Aparada na máquina e navalha.', 25, 25, ['Barba']),
      V(12, 5, 'Corte + Barba', 'Combo da casa.', 50, 55, ['Social', 'Barba'])
    ];
    const P = (i, shop, barber, title, styles) => ({ id: I(), shopId: sh[shop], barberId: bb[barber], title, imageUrl: `art:work-${i}`, styles, createdAt: nowIso() });
    const portfolio = [
      P(1, 0, 0, 'Degradê baixo', ['Degradê']), P(2, 0, 0, 'Freestyle clean', ['Freestyle']), P(5, 0, 1, 'Social com risco', ['Social']),
      P(3, 1, 2, 'Social clássico', ['Social']), P(6, 1, 2, 'Barba na navalha', ['Barba']),
      P(4, 2, 3, 'Americano', ['Americano']), P(7, 2, 3, 'Degradê kids', ['Infantil']),
      P(8, 3, 4, 'Barba desenhada', ['Barba']), P(5, 4, 5, 'Freestyle raiz', ['Freestyle']), P(1, 5, 6, 'Social de domingo', ['Social'])
    ];
    const appointments = [], reviews = [];
    const mk = (userId, shop, barber, service, dayOffset, hhmm, status) => {
      const start = dateOnlyLocal(spYMD(Date.now() + dayOffset * 86400000), hhmm);
      const dur = services[service].duration;
      const a = { id: I(), userId, shopId: sh[shop], barberId: bb[barber], serviceId: ss[service], start: start.toISOString(), end: new Date(start.getTime() + dur * 60000).toISOString(), status, createdAt: new Date(start.getTime() - 2 * 86400000).toISOString() };
      appointments.push(a); return a;
    };
    const rv = (a, userId, shop, barber, rating, comment, offset = 0) => reviews.push({ id: I(), appointmentId: a ? a.id : null, userId, shopId: sh[shop], barberId: bb[barber], rating, comment, createdAt: new Date(Date.now() - offset * 86400000).toISOString(), seed: !a });
    const a1 = mk(clientId, 0, 0, 0, -10, '14:00', 'completed');
    const a2 = mk(clientId, 1, 2, 2, -4, '16:00', 'completed');
    rv(a1, clientId, 0, 0, 5, 'Ótimo degradê e atendimento no horário.', 10);
    rv(a2, clientId, 1, 2, 4, 'Ambiente muito tranquilo e bom corte.', 4);
    rv(null, clientId, 2, 3, 5, 'Equipe muito boa e espaço moderno.', 20);
    const [ana, bruno, carlos, diego, elisa] = extra.map(e => e.id);
    const hist = [[ana, 0, 0, -30, '10:00', 5, 'João desenhou exatamente o que eu pedi. Voltarei.'], [bruno, 0, 1, -26, '18:00', 4, 'Corte e barba impecáveis, só atrasou uns 10 minutos.'], [carlos, 0, 0, -21, '15:30', 5, 'Melhor degradê da cidade, sem exagero.'], [diego, 0, 1, -17, '11:00', 5, 'Lucas entende de visagismo de verdade.'], [elisa, 0, 0, -13, '14:30', 3, 'Corte bom, mas o espaço estava cheio.'], [ana, 0, 0, -8, '10:30', 5, 'Já virou meu lugar fixo.'], [bruno, 0, 0, -6, '16:30', 4, ''], [carlos, 0, 1, -3, '17:00', 5, 'Atendimento nota dez.']];
    hist.forEach(([u, s, sv, d, t, r, c]) => { const a = mk(u, 0, sv === 0 ? 0 : 1, sv, d, t, 'completed'); if (r) rv(a, u, 0, sv === 0 ? 0 : 1, r, c, -d); });
    mk(ana, 0, 0, 0, 0, '16:00', 'confirmed'); mk(bruno, 0, 1, 1, 0, '18:30', 'pending'); mk(diego, 0, 0, 0, 1, '10:30', 'pending'); mk(elisa, 0, 1, 1, 1, '15:00', 'confirmed'); mk(clientId, 0, 0, 0, 3, '11:00', 'pending');
    rv(null, ana, 3, 4, 4, 'Tem tudo que eu procuro em um corte moderno.', 12);
    rv(null, bruno, 4, 5, 5, 'O Davi manda muito bem no freestyle.', 9);
    rv(null, elisa, 5, 6, 5, 'Preço honesto e corte caprichado.', 15);
    rv(null, diego, 5, 6, 4, 'Atendimento família, recomendo.', 22);
    rv(null, carlos, 3, 4, 5, 'A barba na navalha é outro nível.', 7);
    rv(null, ana, 1, 2, 5, 'Toalha quente e navalha: perfeito.', 18);
    return { meta: { version: 2, createdAt: nowIso() }, users, shops, barbers, services, portfolio, appointments, reviews };
  }

  /* ---------- store ---------- */
  let db = null;
  function persist() { store.set(LS_DB, JSON.stringify(db)); }
  async function init() {
    try { const raw = store.get(LS_DB); if (raw) db = JSON.parse(raw); } catch (_) { db = null; }
    if (!db || !Array.isArray(db.shops)) { db = await createSeed(); persist(); }
    for (const k of ['users', 'shops', 'barbers', 'services', 'portfolio', 'appointments', 'reviews']) if (!Array.isArray(db[k])) db[k] = [];
  }
  async function reset() { store.del(LS_DB); store.del(LS_SES); db = await createSeed(); persist(); }

  /* ---------- domain helpers ---------- */
  const shopForOwner = oid => db.shops.find(s => s.ownerId === oid) || null;
  function enrichShop(shop, lat = null, lng = null) {
    const barbers = db.barbers.filter(b => b.shopId === shop.id && b.active !== false);
    const services = db.services.filter(s => s.shopId === shop.id && s.active !== false);
    const reviews = db.reviews.filter(r => r.shopId === shop.id);
    const d = haversineKm(lat, lng, shop.lat, shop.lng);
    return { ...shop, rating: Number(avg(reviews.map(r => r.rating)).toFixed(1)), reviewCount: reviews.length,
      minPrice: services.length ? Math.min(...services.map(s => Number(s.price) || 0)) : 0, maxPrice: services.length ? Math.max(...services.map(s => Number(s.price) || 0)) : 0,
      distanceKm: d == null ? null : Number(d.toFixed(1)), barberCount: barbers.length, serviceCount: services.length, barberNames: barbers.map(b => b.name),
      barberList: barbers.map(b => ({ id: b.id, name: b.name, photo: b.photo })), specialties: [...new Set(barbers.flatMap(b => b.specialties || []))] };
  }
  function fullShop(shop, lat = null, lng = null) {
    const base = enrichShop(shop, lat, lng);
    const barbers = db.barbers.filter(b => b.shopId === shop.id && b.active !== false).map(b => {
      const rr = db.reviews.filter(r => r.barberId === b.id);
      return { ...b, rating: Number(avg(rr.map(r => r.rating)).toFixed(1)), reviewCount: rr.length, portfolio: db.portfolio.filter(p => p.barberId === b.id) };
    });
    const services = db.services.filter(s => s.shopId === shop.id && s.active !== false);
    const portfolio = db.portfolio.filter(p => p.shopId === shop.id);
    const reviews = db.reviews.filter(r => r.shopId === shop.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(r => ({ ...r, userName: db.users.find(u => u.id === r.userId)?.name || 'Cliente', barberName: db.barbers.find(b => b.id === r.barberId)?.name || null }));
    return { ...base, barbers, services, portfolio, reviews };
  }
  function getSlots({ barber, service, date }) {
    if (!barber || !service || !date) return [];
    const [y, m, d] = String(date).split('-').map(Number);
    if (![y, m, d].every(Number.isFinite)) return [];
    const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const sc = barber.schedule || {};
    if (!(sc.days || []).map(Number).includes(day)) return [];
    const startMin = parseTime(sc.start), endMin = parseTime(sc.end);
    if (startMin === null || endMin === null) return [];
    const duration = Math.max(15, Number(service.duration) || 30);
    const existing = db.appointments.filter(a => a.barberId === barber.id && a.status !== 'cancelled' && spYMD(a.start) === date);
    const out = [];
    for (let t = startMin; t + duration <= endMin; t += 30) {
      const hhmm = toTime(t), ls = dateOnlyLocal(date, hhmm);
      if (!ls || ls.getTime() < Date.now() + 5 * 60000) continue;
      const le = new Date(ls.getTime() + duration * 60000);
      if (!existing.some(a => new Date(a.start) < le && new Date(a.end) > ls)) out.push({ time: hhmm, start: ls.toISOString(), end: le.toISOString() });
    }
    return out;
  }

  /* ---------- routes ---------- */
  const routes = [];
  const R = (method, pattern, roles, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:[a-z]+/gi, '([^/]+)') + '$'), keys: (pattern.match(/:[a-z]+/gi) || []).map(k => k.slice(1)), roles, fn });
  const sessionUser = () => { const id = store.get(LS_SES); return id ? db.users.find(u => u.id === id && u.active !== false) || null : null; };
  const setSession = u => u ? store.set(LS_SES, u.id) : store.del(LS_SES);
  const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

  R('GET', '/api/auth/me', null, ({ user }) => ({ user: safeUser(user) }));
  R('GET', '/api/meta', null, () => {
    const cuts = [...new Set(db.services.flatMap(s => s.styles || []).concat(db.barbers.flatMap(b => b.specialties || [])))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const ambiences = [...new Set(db.shops.flatMap(s => s.ambienceStyles || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const act = db.shops.filter(s => s.active !== false);
    return { cuts, ambiences, counts: { shops: act.length, barbers: db.barbers.filter(b => b.active !== false).length, reviews: db.reviews.length, rating: Number(avg(db.reviews.map(r => r.rating)).toFixed(1)) },
      plans: [{ id: 'freemium', name: 'Freemium', price: 0, description: 'Cadastro gratuito + recursos essenciais.' }, { id: 'basic', name: 'Básico', price: 29.9, description: 'Gestão de agenda e divulgação padronizada.' }, { id: 'professional', name: 'Profissional', price: 59.9, description: 'Recursos avançados, relatórios e mais visibilidade.' }],
      commissionModel: { status: 'a_decidir', example: '5% por agendamento (modelo previsto no escopo, sem cobrança real integrada).' } };
  });
  R('POST', '/api/auth/register', null, async ({ body }) => {
    const name = clean(body.name, 120), email = normalize(body.email), password = String(body.password || ''), role = body.role === 'owner' ? 'owner' : 'customer';
    if (name.length < 2 || !email.includes('@') || password.length < 6) fail(400, 'Preencha nome, e-mail válido e senha com pelo menos 6 caracteres.');
    if (db.users.some(u => normalize(u.email) === email)) fail(409, 'Este e-mail já está cadastrado.');
    const user = { id: uid(), name, email, passwordHash: await hashPw(password), role, phone: clean(body.phone, 30), active: true, createdAt: nowIso(), profile: { lat: null, lng: null, locationName: '', favoriteShopIds: [], favoriteBarberIds: [], preferredCuts: [], preferredAmbience: [], priceMin: 0, priceMax: 100 } };
    db.users.push(user); persist(); setSession(user); return { user: safeUser(user) };
  });
  R('POST', '/api/auth/login', null, async ({ body }) => {
    const email = normalize(body.email), user = db.users.find(u => normalize(u.email) === email);
    if (!user || user.active === false || user.passwordHash !== await hashPw(String(body.password || ''))) fail(401, 'E-mail ou senha inválidos.');
    setSession(user); return { user: safeUser(user) };
  });
  R('POST', '/api/auth/logout', null, () => { setSession(null); return { ok: true }; });
  R('PUT', '/api/profile', ['customer', 'owner', 'admin'], ({ user, body }) => {
    user.name = clean(body.name || user.name, 120); user.phone = clean(body.phone ?? user.phone, 30); user.profile = user.profile || {};
    if (user.role === 'customer') {
      if (body.lat !== undefined) user.profile.lat = num(body.lat, null);
      if (body.lng !== undefined) user.profile.lng = num(body.lng, null);
      if (body.locationName !== undefined) user.profile.locationName = clean(body.locationName, 160);
      if (body.preferredCuts !== undefined) user.profile.preferredCuts = parseArray(body.preferredCuts);
      if (body.preferredAmbience !== undefined) user.profile.preferredAmbience = parseArray(body.preferredAmbience);
      if (body.priceMin !== undefined) user.profile.priceMin = Math.max(0, num(body.priceMin, 0));
      if (body.priceMax !== undefined) user.profile.priceMax = Math.max(0, num(body.priceMax, 100));
    }
    persist(); return { user: safeUser(user) };
  });

  R('GET', '/api/search', null, ({ user, query }) => {
    const q = normalize(query.q || ''), maxDistance = num(query.distance), maxPrice = num(query.price), minRating = num(query.rating);
    const serviceQ = normalize(query.service || ''), ambienceQ = normalize(query.ambience || '');
    const lat = num(query.lat, user?.profile?.lat ?? null), lng = num(query.lng, user?.profile?.lng ?? null), sort = query.sort || 'match';
    let results = db.shops.filter(s => s.active !== false).map(s => {
      const e = enrichShop(s, lat, lng);
      const barbers = db.barbers.filter(b => b.shopId === s.id && b.active !== false), services = db.services.filter(x => x.shopId === s.id && x.active !== false);
      const hay = normalize([s.name, s.description, s.city, s.address, s.district, ...(s.ambienceStyles || []), ...barbers.flatMap(b => [b.name, b.bio, ...(b.specialties || [])]), ...services.flatMap(x => [x.name, ...(x.styles || [])])].join(' '));
      const serviceHay = normalize(services.flatMap(x => [x.name, ...(x.styles || [])]).concat(barbers.flatMap(b => b.specialties || [])).join(' '));
      const ambienceHay = normalize((s.ambienceStyles || []).join(' '));
      let score = (s.featured ? 3 : 0) + e.rating;
      if (q && hay.includes(q)) score += 6; if (serviceQ && serviceHay.includes(serviceQ)) score += 5; if (ambienceQ && ambienceHay.includes(ambienceQ)) score += 4;
      if (user?.role === 'customer') { const p = user.profile || {}; score += (p.preferredCuts || []).filter(x => serviceHay.includes(normalize(x))).length * 1.2; score += (p.preferredAmbience || []).filter(x => ambienceHay.includes(normalize(x))).length * 0.8; }
      return { ...e, score, matchedBarbers: barbers.filter(b => !q || normalize([b.name, ...(b.specialties || [])].join(' ')).includes(q)).map(b => ({ id: b.id, name: b.name, specialties: b.specialties })) };
    }).filter(x => {
      if (q) { const detail = normalize([x.name, x.description, x.district, ...x.barberNames, ...x.specialties, ...(x.ambienceStyles || [])].join(' ')); const sn = db.services.filter(s => s.shopId === x.id).map(s => `${s.name} ${(s.styles || []).join(' ')}`).join(' '); if (!detail.includes(q) && !normalize(sn).includes(q)) return false; }
      if (maxDistance != null && (x.distanceKm == null || x.distanceKm > maxDistance)) return false;
      if (maxPrice != null && x.minPrice > maxPrice) return false;
      if (minRating != null && x.rating < minRating) return false;
      if (serviceQ) { const h = normalize(db.services.filter(s => s.shopId === x.id).flatMap(s => [s.name, ...(s.styles || [])]).concat(x.specialties).join(' ')); if (!h.includes(serviceQ)) return false; }
      if (ambienceQ && !normalize((x.ambienceStyles || []).join(' ')).includes(ambienceQ)) return false;
      return true;
    });
    const sorters = { rating: (a, b) => b.rating - a.rating, distance: (a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9), price: (a, b) => a.minPrice - b.minPrice, match: (a, b) => b.score - a.score || b.rating - a.rating };
    results.sort(sorters[sort] || sorters.match);
    return { results, location: { lat, lng } };
  });
  R('GET', '/api/shops/:id', null, ({ user, params, query }) => {
    const shop = db.shops.find(s => s.id === params.id && s.active !== false); if (!shop) fail(404, 'Barbearia não encontrada.');
    return { shop: fullShop(shop, num(query.lat, user?.profile?.lat ?? null), num(query.lng, user?.profile?.lng ?? null)) };
  });
  R('GET', '/api/barbers/:id', null, ({ params }) => {
    const barber = db.barbers.find(b => b.id === params.id && b.active !== false); if (!barber) fail(404, 'Barbeiro não encontrado.');
    const shop = db.shops.find(s => s.id === barber.shopId && s.active !== false); if (!shop) fail(404, 'Barbearia indisponível.');
    const reviews = db.reviews.filter(r => r.barberId === barber.id).map(r => ({ ...r, userName: db.users.find(u => u.id === r.userId)?.name || 'Cliente' }));
    return { barber: { ...barber, rating: Number(avg(reviews.map(r => r.rating)).toFixed(1)), reviewCount: reviews.length, portfolio: db.portfolio.filter(p => p.barberId === barber.id), reviews, shop: enrichShop(shop) }, services: db.services.filter(s => s.shopId === shop.id && s.active !== false) };
  });
  R('GET', '/api/shops/:id/slots', null, ({ params, query }) => {
    const shop = db.shops.find(s => s.id === params.id && s.active !== false);
    const barber = db.barbers.find(b => b.id === query.barberId && b.shopId === shop?.id && b.active !== false);
    const service = db.services.find(s => s.id === query.serviceId && s.shopId === shop?.id && s.active !== false);
    if (!shop || !barber || !service) fail(400, 'Barbearia, barbeiro ou serviço inválido.');
    return { slots: getSlots({ barber, service, date: clean(query.date, 10) }) };
  });

  R('POST', '/api/favorites/toggle', ['customer'], ({ user, body }) => {
    const type = body.type === 'barber' ? 'barber' : 'shop', tid = clean(body.id, 80);
    if (type === 'shop' && !db.shops.some(s => s.id === tid)) fail(404, 'Barbearia não encontrada.');
    if (type === 'barber' && !db.barbers.some(b => b.id === tid)) fail(404, 'Barbeiro não encontrado.');
    user.profile = user.profile || {}; const key = type === 'shop' ? 'favoriteShopIds' : 'favoriteBarberIds'; user.profile[key] = user.profile[key] || [];
    const i = user.profile[key].indexOf(tid); let active; if (i >= 0) { user.profile[key].splice(i, 1); active = false; } else { user.profile[key].push(tid); active = true; }
    persist(); return { active, user: safeUser(user) };
  });

  R('POST', '/api/appointments', ['customer'], ({ user, body }) => {
    const shop = db.shops.find(s => s.id === body.shopId && s.active !== false);
    const barber = db.barbers.find(b => b.id === body.barberId && b.shopId === shop?.id && b.active !== false);
    const service = db.services.find(s => s.id === body.serviceId && s.shopId === shop?.id && s.active !== false);
    if (!shop || !barber || !service) fail(400, 'Dados do agendamento inválidos.');
    const slot = getSlots({ barber, service, date: clean(body.date, 10) }).find(s => s.time === clean(body.time, 5));
    if (!slot) fail(409, 'Este horário não está mais disponível.');
    const appointment = { id: uid(), userId: user.id, shopId: shop.id, barberId: barber.id, serviceId: service.id, start: slot.start, end: slot.end, status: 'pending', createdAt: nowIso() };
    db.appointments.push(appointment); persist(); return { appointment };
  });
  R('GET', '/api/appointments/mine', ['customer'], ({ user }) => ({ appointments: db.appointments.filter(a => a.userId === user.id).sort((a, b) => new Date(b.start) - new Date(a.start)).map(a => ({ ...a, shop: db.shops.find(s => s.id === a.shopId), barber: db.barbers.find(b => b.id === a.barberId), service: db.services.find(s => s.id === a.serviceId), review: db.reviews.find(r => r.appointmentId === a.id) || null })) }));
  R('PATCH', '/api/appointments/:id/cancel', ['customer'], ({ user, params }) => {
    const a = db.appointments.find(x => x.id === params.id && x.userId === user.id); if (!a) fail(404, 'Agendamento não encontrado.');
    if (!['pending', 'confirmed'].includes(a.status)) fail(400, 'Este agendamento não pode ser cancelado.');
    if (new Date(a.start) <= new Date()) fail(400, 'Não é possível cancelar um horário já iniciado.');
    a.status = 'cancelled'; a.cancelledAt = nowIso(); persist(); return { appointment: a };
  });
  R('POST', '/api/reviews', ['customer'], ({ user, body }) => {
    const ap = db.appointments.find(a => a.id === body.appointmentId && a.userId === user.id);
    if (!ap || ap.status !== 'completed') fail(400, 'Só é possível avaliar atendimentos concluídos.');
    if (db.reviews.some(r => r.appointmentId === ap.id)) fail(409, 'Este atendimento já foi avaliado.');
    const rating = Math.round(num(body.rating, 0)); if (rating < 1 || rating > 5) fail(400, 'A nota deve ser de 1 a 5.');
    const review = { id: uid(), appointmentId: ap.id, userId: user.id, shopId: ap.shopId, barberId: ap.barberId, rating, comment: clean(body.comment, 800), createdAt: nowIso() };
    db.reviews.push(review); persist(); return { review };
  });

  /* owner */
  R('GET', '/api/owner/shop', ['owner'], ({ user }) => { const s = shopForOwner(user.id); return { shop: s ? fullShop(s) : null }; });
  R('POST', '/api/owner/shop', ['owner'], ({ user, body }) => {
    if (shopForOwner(user.id)) fail(409, 'Este usuário já possui uma barbearia.');
    const name = clean(body.name, 120), lat = num(body.lat), lng = num(body.lng);
    if (!name || lat === null || lng === null) fail(400, 'Informe nome, latitude e longitude do estabelecimento.');
    const shop = { id: uid(), ownerId: user.id, name, slug: normalize(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), description: clean(body.description, 1000), address: clean(body.address, 180), city: clean(body.city, 80), state: clean(body.state, 2).toUpperCase(), zip: clean(body.zip, 12), lat, lng, phone: clean(body.phone, 30), ambienceStyles: parseArray(body.ambienceStyles), photo: 'art:shop-default', featured: false, plan: 'freemium', active: true, createdAt: nowIso(), updatedAt: nowIso() };
    db.shops.push(shop); persist(); return { shop };
  });
  R('PUT', '/api/owner/shop', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    for (const k of ['name', 'description', 'address', 'city', 'zip', 'phone']) if (body[k] !== undefined) shop[k] = clean(body[k], k === 'description' ? 1000 : 180);
    if (body.state !== undefined) shop.state = clean(body.state, 2).toUpperCase();
    if (body.lat !== undefined) shop.lat = num(body.lat, shop.lat); if (body.lng !== undefined) shop.lng = num(body.lng, shop.lng);
    if (body.ambienceStyles !== undefined) shop.ambienceStyles = parseArray(body.ambienceStyles);
    shop.updatedAt = nowIso(); persist(); return { shop: fullShop(shop) };
  });
  R('POST', '/api/owner/shop-photo', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    if (!body.image) fail(400, 'Envie uma imagem.'); shop.photo = body.image; shop.updatedAt = nowIso(); persist(); return { url: shop.photo };
  });
  R('POST', '/api/owner/barbers', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    const name = clean(body.name, 120); if (!name) fail(400, 'Informe o nome do barbeiro.');
    const days = Array.isArray(body.days) && body.days.length ? body.days.map(Number) : [1, 2, 3, 4, 5, 6];
    const barber = { id: uid(), shopId: shop.id, name, bio: clean(body.bio, 800), specialties: parseArray(body.specialties), photo: clean(body.photo, 500) || 'art:barber-default', schedule: { days, start: clean(body.start || '09:00', 5), end: clean(body.end || '19:00', 5) }, active: true, createdAt: nowIso() };
    db.barbers.push(barber); persist(); return { barber };
  });
  R('PUT', '/api/owner/barbers/:id', ['owner'], ({ user, params, body }) => {
    const shop = shopForOwner(user.id), barber = db.barbers.find(b => b.id === params.id && b.shopId === shop?.id); if (!barber) fail(404, 'Barbeiro não encontrado.');
    for (const k of ['name', 'bio', 'photo']) if (body[k] !== undefined) barber[k] = clean(body[k], k === 'bio' ? 800 : 500);
    if (!barber.photo) barber.photo = 'art:barber-default';
    if (body.specialties !== undefined) barber.specialties = parseArray(body.specialties);
    barber.schedule = barber.schedule || {};
    if (body.days !== undefined) barber.schedule.days = (Array.isArray(body.days) ? body.days : parseArray(body.days)).map(Number).filter(n => n >= 0 && n <= 6);
    if (body.start !== undefined) barber.schedule.start = clean(body.start, 5); if (body.end !== undefined) barber.schedule.end = clean(body.end, 5);
    if (body.active !== undefined) barber.active = Boolean(body.active);
    persist(); return { barber };
  });
  R('DELETE', '/api/owner/barbers/:id', ['owner'], ({ user, params }) => {
    const shop = shopForOwner(user.id), barber = db.barbers.find(b => b.id === params.id && b.shopId === shop?.id); if (!barber) fail(404, 'Barbeiro não encontrado.');
    if (db.appointments.some(a => a.barberId === barber.id && ['pending', 'confirmed'].includes(a.status) && new Date(a.start) > new Date())) fail(409, 'Há agendamentos futuros. Desative o barbeiro em vez de excluí-lo.');
    db.barbers = db.barbers.filter(b => b.id !== barber.id); db.portfolio = db.portfolio.filter(p => p.barberId !== barber.id); persist(); return { ok: true };
  });
  R('POST', '/api/owner/services', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    const name = clean(body.name, 120), price = num(body.price), duration = Math.round(num(body.duration, 30)); if (!name || price === null || price < 0) fail(400, 'Informe serviço e preço válidos.');
    const service = { id: uid(), shopId: shop.id, name, description: clean(body.description, 600), price, duration: Math.max(15, duration), styles: parseArray(body.styles), active: true };
    db.services.push(service); persist(); return { service };
  });
  R('PUT', '/api/owner/services/:id', ['owner'], ({ user, params, body }) => {
    const shop = shopForOwner(user.id), s = db.services.find(x => x.id === params.id && x.shopId === shop?.id); if (!s) fail(404, 'Serviço não encontrado.');
    for (const k of ['name', 'description']) if (body[k] !== undefined) s[k] = clean(body[k], k === 'description' ? 600 : 120);
    if (body.price !== undefined) s.price = Math.max(0, num(body.price, s.price)); if (body.duration !== undefined) s.duration = Math.max(15, Math.round(num(body.duration, s.duration)));
    if (body.styles !== undefined) s.styles = parseArray(body.styles); if (body.active !== undefined) s.active = Boolean(body.active);
    persist(); return { service: s };
  });
  R('DELETE', '/api/owner/services/:id', ['owner'], ({ user, params }) => {
    const shop = shopForOwner(user.id), s = db.services.find(x => x.id === params.id && x.shopId === shop?.id); if (!s) fail(404, 'Serviço não encontrado.');
    if (db.appointments.some(a => a.serviceId === s.id && ['pending', 'confirmed'].includes(a.status) && new Date(a.start) > new Date())) fail(409, 'Há agendamentos futuros. Desative o serviço em vez de excluí-lo.');
    db.services = db.services.filter(x => x.id !== s.id); persist(); return { ok: true };
  });
  R('POST', '/api/owner/portfolio', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    const barber = db.barbers.find(b => b.id === body.barberId && b.shopId === shop.id); if (!barber) fail(400, 'Selecione um barbeiro válido.');
    const imageUrl = body.image || clean(body.imageUrl, 500); if (!imageUrl) fail(400, 'Envie uma imagem ou informe uma URL.');
    const item = { id: uid(), shopId: shop.id, barberId: barber.id, title: clean(body.title, 120) || 'Trabalho', imageUrl, styles: parseArray(body.styles), createdAt: nowIso() };
    db.portfolio.push(item); persist(); return { item };
  });
  R('DELETE', '/api/owner/portfolio/:id', ['owner'], ({ user, params }) => {
    const shop = shopForOwner(user.id), item = db.portfolio.find(p => p.id === params.id && p.shopId === shop?.id); if (!item) fail(404, 'Foto não encontrada.');
    db.portfolio = db.portfolio.filter(p => p.id !== item.id); persist(); return { ok: true };
  });
  R('GET', '/api/owner/appointments', ['owner'], ({ user }) => {
    const shop = shopForOwner(user.id); if (!shop) return { appointments: [] };
    return { appointments: db.appointments.filter(a => a.shopId === shop.id).sort((a, b) => new Date(b.start) - new Date(a.start)).map(a => ({ ...a, client: safeUser(db.users.find(u => u.id === a.userId)), barber: db.barbers.find(b => b.id === a.barberId), service: db.services.find(s => s.id === a.serviceId) })) };
  });
  R('PATCH', '/api/owner/appointments/:id/status', ['owner'], ({ user, params, body }) => {
    const shop = shopForOwner(user.id), a = db.appointments.find(x => x.id === params.id && x.shopId === shop?.id); if (!a) fail(404, 'Agendamento não encontrado.');
    const status = clean(body.status, 20); if (!STATUSES.includes(status)) fail(400, 'Status inválido.');
    a.status = status; a.updatedAt = nowIso(); persist(); return { appointment: a };
  });
  R('GET', '/api/owner/reports', ['owner'], ({ user }) => {
    const shop = shopForOwner(user.id); if (!shop) return { report: null };
    const appts = db.appointments.filter(a => a.shopId === shop.id && a.status !== 'cancelled'), completed = appts.filter(a => a.status === 'completed'), reviews = db.reviews.filter(r => r.shopId === shop.id);
    const sc = {}, bc = {}, hc = {}, cf = {};
    completed.forEach(a => { sc[a.serviceId] = (sc[a.serviceId] || 0) + 1; bc[a.barberId] = (bc[a.barberId] || 0) + 1; if (!cf[a.userId] || new Date(a.start) < new Date(cf[a.userId])) cf[a.userId] = a.start; });
    appts.forEach(a => { const h = hourSP(a.start); hc[h] = (hc[h] || 0) + 1; });
    const ms = new Date(); ms.setDate(1); ms.setHours(0, 0, 0, 0);
    const revenue = completed.reduce((t, a) => t + (Number(db.services.find(s => s.id === a.serviceId)?.price) || 0), 0);
    const dist = [5, 4, 3, 2, 1].map(n => ({ stars: n, count: reviews.filter(r => r.rating === n).length }));
    return { report: { totalAppointments: appts.length, completedAppointments: completed.length, avgRating: Number(avg(reviews.map(r => r.rating)).toFixed(1)), newClients: Object.values(cf).filter(d => new Date(d) >= ms).length, revenue, ratingDist: dist,
      topServices: Object.entries(sc).map(([id, count]) => ({ name: db.services.find(s => s.id === id)?.name || 'Serviço removido', count })).sort((a, b) => b.count - a.count).slice(0, 5),
      busyHours: Object.entries(hc).map(([hour, count]) => ({ hour: `${String(hour).padStart(2, '0')}:00`, count })).sort((a, b) => b.count - a.count).slice(0, 6),
      topBarbers: Object.entries(bc).map(([id, count]) => ({ name: db.barbers.find(b => b.id === id)?.name || 'Barbeiro removido', count })).sort((a, b) => b.count - a.count).slice(0, 5) } };
  });
  R('PUT', '/api/owner/plan', ['owner'], ({ user, body }) => {
    const shop = shopForOwner(user.id); if (!shop) fail(404, 'Cadastre sua barbearia primeiro.');
    const plan = clean(body.plan, 20); if (!['freemium', 'basic', 'professional'].includes(plan)) fail(400, 'Plano inválido.');
    shop.plan = plan; shop.updatedAt = nowIso(); persist(); return { shop };
  });

  /* admin */
  R('GET', '/api/admin/overview', ['admin'], () => ({ overview: { users: db.users.length, customers: db.users.filter(u => u.role === 'customer').length, owners: db.users.filter(u => u.role === 'owner').length, shops: db.shops.length, activeShops: db.shops.filter(s => s.active !== false).length, appointments: db.appointments.length, reviews: db.reviews.length } }));
  R('GET', '/api/admin/users', ['admin'], () => ({ users: db.users.map(safeUser) }));
  R('PATCH', '/api/admin/users/:id', ['admin'], ({ user, params, body }) => {
    const u = db.users.find(x => x.id === params.id); if (!u) fail(404, 'Usuário não encontrado.');
    if (u.id === user.id && body.active === false) fail(400, 'Você não pode suspender sua própria conta.');
    if (body.active !== undefined) u.active = Boolean(body.active); persist(); return { user: safeUser(u) };
  });
  R('GET', '/api/admin/shops', ['admin'], () => ({ shops: db.shops.map(s => enrichShop(s)) }));
  R('PATCH', '/api/admin/shops/:id', ['admin'], ({ params, body }) => {
    const s = db.shops.find(x => x.id === params.id); if (!s) fail(404, 'Barbearia não encontrada.');
    if (body.active !== undefined) s.active = Boolean(body.active); if (body.featured !== undefined) s.featured = Boolean(body.featured); s.updatedAt = nowIso(); persist(); return { shop: enrichShop(s) };
  });
  R('GET', '/api/admin/appointments', ['admin'], () => ({ appointments: db.appointments.slice().sort((a, b) => new Date(b.start) - new Date(a.start)).map(a => ({ ...a, client: safeUser(db.users.find(u => u.id === a.userId)), shop: db.shops.find(s => s.id === a.shopId), barber: db.barbers.find(b => b.id === a.barberId), service: db.services.find(s => s.id === a.serviceId) })) }));
  R('PATCH', '/api/admin/appointments/:id/status', ['admin'], ({ params, body }) => {
    const a = db.appointments.find(x => x.id === params.id); if (!a) fail(404, 'Agendamento não encontrado.');
    const status = clean(body.status, 20); if (!STATUSES.includes(status)) fail(400, 'Status inválido.');
    a.status = status; a.updatedAt = nowIso(); persist(); return { appointment: a };
  });
  R('GET', '/api/admin/reviews', ['admin'], () => ({ reviews: db.reviews.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(r => ({ ...r, userName: db.users.find(u => u.id === r.userId)?.name || 'Cliente', shopName: db.shops.find(s => s.id === r.shopId)?.name || 'Barbearia', barberName: db.barbers.find(b => b.id === r.barberId)?.name || 'Profissional' })) }));
  R('DELETE', '/api/admin/reviews/:id', ['admin'], ({ params }) => {
    const r = db.reviews.find(x => x.id === params.id); if (!r) fail(404, 'Avaliação não encontrada.');
    db.reviews = db.reviews.filter(x => x.id !== r.id); persist(); return { ok: true };
  });

  async function request(method, url, body = {}) {
    if (!db) await init();
    const u = new URL(url, 'http://local'); const query = Object.fromEntries(u.searchParams.entries());
    for (const r of routes) {
      if (r.method !== method) continue; const m = r.re.exec(u.pathname); if (!m) continue;
      const params = {}; r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1]));
      const user = sessionUser();
      try {
        if (r.roles) { if (!user) fail(401, 'Faça login para continuar.'); if (r.roles.length && !r.roles.includes(user.role)) fail(403, 'Você não tem permissão para esta ação.'); }
        const out = await r.fn({ user, params, query, body: body || {} });
        return JSON.parse(JSON.stringify(out));
      } catch (e) { if (e instanceof HttpError) throw e; console.error(e); throw new Error('Erro interno.'); }
    }
    throw new Error('Rota não encontrada.');
  }
  return { init, request, reset, storageWarning: false, TZ };
})();

/* Ilustrações geradas em SVG (substituem os placeholders do projeto original). Tokens "art:..." viram data URIs. */
const Art = (() => {
  const cache = {};
  const uri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const PAL = [
    ['#2a2118', '#d9a441', '#f1cf86'], ['#1d2420', '#c98a3c', '#ecc98b'], ['#261b1b', '#c5683f', '#f0b88f'],
    ['#1b2029', '#b99552', '#e8d3a1'], ['#231f2a', '#cf9a52', '#f4d9a6'], ['#1f2118', '#a9a04a', '#e6dd9b']
  ];
  const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  function shop(n) {
    const [bg, a, b] = PAL[(n - 1 + PAL.length) % PAL.length];
    const wins = 2 + (n % 2);
    let w = '';
    const ww = 130, gap = 34, total = wins * ww + (wins - 1) * gap, x0 = 460 - total / 2 + 20;
    for (let i = 0; i < wins; i++) {
      const x = x0 + i * (ww + gap);
      w += `<rect x="${x}" y="250" width="${ww}" height="170" rx="${ww / 2}" ry="${ww / 2}" fill="url(#glow)"/><rect x="${x}" y="250" width="${ww}" height="170" rx="${ww / 2}" fill="none" stroke="${b}" stroke-opacity=".5" stroke-width="3"/><path d="M${x + ww / 2} 250v170M${x} 340h${ww}" stroke="${bg}" stroke-opacity=".55" stroke-width="4"/>`;
    }
    let aw = ''; for (let i = 0; i < 16; i++) aw += `<path d="M${120 + i * 50} 190h50l-8 52h-50z" fill="${i % 2 ? bg : a}" />`;
    return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#0c0b09"/></linearGradient>
      <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient>
      <radialGradient id="halo" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="${a}" stop-opacity=".38"/><stop offset="1" stop-color="${a}" stop-opacity="0"/></radialGradient>
      <pattern id="stp" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="13" height="26" fill="${a}"/><rect x="13" width="13" height="26" fill="#14110d"/></pattern></defs>
      <rect width="800" height="520" fill="url(#sky)"/><rect width="800" height="520" fill="url(#halo)"/>
      ${[...Array(40)].map((_, i) => `<circle cx="${(hash('s' + n + i) % 800)}" cy="${(hash('t' + n + i) % 150)}" r="${(i % 3) * .5 + .7}" fill="${b}" opacity="${.15 + (i % 5) * .07}"/>`).join('')}
      <rect x="90" y="150" width="620" height="370" rx="6" fill="#14110d"/><rect x="90" y="150" width="620" height="40" fill="${a}" opacity=".9"/>
      <rect x="120" y="158" width="560" height="24" rx="3" fill="#14110d" opacity=".9"/>${aw}
      ${w}
      <rect x="40" y="170" width="38" height="320" rx="19" fill="#0c0b09" stroke="${a}" stroke-width="3"/><rect x="48" y="184" width="22" height="292" rx="11" fill="url(#stp)"/>
      <circle cx="59" cy="160" r="12" fill="${a}"/><circle cx="59" cy="500" r="12" fill="${a}"/>
      <rect x="0" y="470" width="800" height="50" fill="#0c0b09"/><rect x="0" y="470" width="800" height="3" fill="${a}" opacity=".6"/></svg>`);
  }

  function work(n) {
    const [bg, a, b] = PAL[(n + 2) % PAL.length];
    let body = '';
    const kind = n % 4;
    if (kind === 1) { // degradê
      for (let i = 0; i < 46; i++) { const y = 40 + i * 11.5, len = 80 + Math.abs(Math.sin(i * .2)) * 40 + (46 - i) * 8; body += `<rect x="${300 - len / 2}" y="${y}" width="${len}" height="6" rx="3" fill="${i < 20 ? b : a}" opacity="${.25 + i / 60}"/>`; }
    } else if (kind === 2) { // freestyle
      for (let i = 0; i < 18; i++) body += `<path d="M${70 + i * 8} 520C${160 + i * 10} ${200 - i * 3} ${320 - i * 6} ${430 + i * 4} ${540 - i * 5} 110" fill="none" stroke="${i % 3 ? a : b}" stroke-width="${i % 3 ? 3 : 5}" stroke-linecap="round" opacity=".8"/>`;
      body += `<circle cx="470" cy="150" r="26" fill="none" stroke="${b}" stroke-width="4"/>`;
    } else if (kind === 3) { // social / risca
      for (let i = 0; i < 60; i++) body += `<path d="M${60 + i * 8} 560Q${100 + i * 6} 300 ${210 + i * 5} ${50 + (i % 7) * 4}" fill="none" stroke="${i % 8 === 0 ? b : a}" stroke-width="2.5" opacity="${i % 8 === 0 ? 1 : .55}"/>`;
      body += `<path d="M215 40Q230 300 190 560" stroke="${bg}" stroke-width="10"/>`;
    } else { // americano / crosshatch
      for (let i = 0; i < 30; i++) body += `<path d="M${-40 + i * 28} 600L${240 + i * 28} 0" stroke="${a}" stroke-width="2" opacity="${.15 + (i % 6) * .1}"/><path d="M${640 - i * 28} 600L${360 - i * 28} 0" stroke="${b}" stroke-width="1.5" opacity="${.1 + (i % 4) * .08}"/>`;
      body += `<rect x="150" y="150" width="300" height="300" rx="150" fill="${bg}" stroke="${b}" stroke-width="3"/>`;
    }
    return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="${bg}"/><rect width="600" height="600" fill="url(#v)"/><defs><radialGradient id="v" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient></defs>${body}</svg>`);
  }

  function avatar(name, idx) {
    const parts = String(name || '?').trim().split(/\s+/);
    const ini = ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
    const [bg, a, b] = PAL[(idx != null ? idx : hash(name)) % PAL.length];
    return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#0c0b09"/></linearGradient><pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="14" height="28" fill="${a}" opacity=".16"/></pattern></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#p)"/><circle cx="200" cy="200" r="118" fill="none" stroke="${a}" stroke-width="3" opacity=".7"/><text x="200" y="238" text-anchor="middle" font-family="Arial Narrow,Arial,Helvetica,sans-serif" font-weight="800" font-size="116" letter-spacing="2" fill="${b}">${ini}</text></svg>`);
  }

  function get(token, name) {
    if (!token || typeof token !== 'string') return null;
    if (!token.startsWith('art:')) return token;
    const key = token + '|' + (name || '');
    if (cache[key]) return cache[key];
    const [, kind, id] = token.match(/^art:([a-z]+)-?(.*)$/) || [];
    let out;
    if (kind === 'shop') out = shop(Number(id) || 7);
    else if (kind === 'work') out = work(Number(id) || 1);
    else if (kind === 'barber') out = avatar(name || 'Barbeiro', Number(id) ? Number(id) - 1 : undefined);
    else out = shop(7);
    return (cache[key] = out);
  }
  return { get, avatar };
})();

/* Deu Régua — interface (SPA). Fala com Backend.request() no lugar do fetch('/api/...'). */
const LOGO = 'data:image/png;base64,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';
const $ = id => document.getElementById(id);
const appEl = $('app'), navEl = $('mainNav'), accountEl = $('accountArea'), modalRoot = $('modalRoot'), toastRoot = $('toastRoot');
const TZ = 'America/Sao_Paulo';
const TOP = ['discover', 'compare', 'plans', 'appointments', 'profile', 'owner', 'admin'];
const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

const state = {
  me: null, meta: { cuts: [], ambiences: [], plans: [], counts: {} },
  compare: new Set((() => { try { return JSON.parse(lsGet('deu_regua_compare') || '[]'); } catch (_) { return []; } })()),
  filters: { q: '', distance: '', price: '', service: '', rating: '', ambience: '', sort: 'match', lat: '', lng: '' },
  loc: null, ownerTab: 'overview', adminTab: 'shops'
};
let route = { name: 'discover', id: null };
let bk = null;

/* ---------- utilidades ---------- */
const esc = (v = '') => String(v ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
const money = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number(v) % 1 ? 2 : 0 }).format(Number(v) || 0);
const fmt = o => new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: TZ });
const F = { dt: fmt({ day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }), d: fmt({ day: '2-digit', month: 'short', year: 'numeric' }), day: fmt({ day: '2-digit' }), mon: fmt({ month: 'short' }), t: fmt({ hour: '2-digit', minute: '2-digit' }), wd: fmt({ weekday: 'short' }), ymd: new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }) };
const dateTime = v => v ? F.dt.format(new Date(v)).replace(/\./g, '') : '-';
const shortDate = v => v ? F.d.format(new Date(v)).replace(/\./g, '') : '-';
const ymd = v => F.ymd.format(new Date(v));
const num1 = v => Number(v || 0).toFixed(1).replace('.', ',');
const km = v => `${Number(v).toFixed(1).replace('.', ',')} km`;
const statusLabel = s => ({ pending: 'Pendente', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado' }[s] || s);
const roleLabel = r => ({ customer: 'Cliente', owner: 'Barbearia', admin: 'Administrador' }[r] || r);
const initials = n => String(n || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
const isFavShop = id => !!state.me?.profile?.favoriteShopIds?.includes(id);
const isFavBarber = id => !!state.me?.profile?.favoriteBarberIds?.includes(id);
const img = (src, name) => Art.get(src, name) || Art.get('art:shop-7');
const avatarOf = b => img(b.photo, b.name);

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>', heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>',
  scissors: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5 20 18M8 16.5 20 6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4.5-6 8-6s7 2 8 6"/>', scale: '<path d="M12 4v16M6 20h12M5 7h14"/><path d="m5 7-3 7a3 3 0 0 0 6 0L5 7ZM19 7l-3 7a3 3 0 0 0 6 0l-3-7Z"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>', back: '<path d="M19 12H5m6-6-6 6 6 6"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>', moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
  store: '<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M10 20v-5h4v5"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1Z"/>'
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const starRow = r => `<span class="rating"><svg class="ic fill stars" viewBox="0 0 24 24" aria-hidden="true">${ICONS.star}</svg>${r ? num1(r) : 'novo'}</span>`;
const loader = () => '<div class="page-loader" role="status" aria-label="Carregando"><span></span><span></span><span></span></div>';
const empty = (icon, title, text, action = '') => `<div class="empty"><div class="ico">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
const tags = (arr, n = 99) => (arr || []).slice(0, n).map(x => `<span class="tag">${esc(x)}</span>`).join('');

async function shrink(file, max = 1000) {
  const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  if (!file.type.startsWith('image/')) throw new Error('Apenas imagens são permitidas.');
  return await new Promise(res => {
    const im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .78)); };
    im.onerror = () => res(dataUrl); im.src = dataUrl;
  });
}
async function api(url, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  let body = opts.body;
  if (body instanceof FormData) {
    const o = {};
    for (const [k, v] of body.entries()) {
      if (v instanceof File) { if (v.size) o.image = await shrink(v); }
      else if (k in o) (Array.isArray(o[k]) ? o[k] : (o[k] = [o[k]])).push(v); else o[k] = v;
    }
    body = o;
  }
  return Backend.request(method, url, body || {});
}
function toast(message, type = 'success') {
  const el = document.createElement('div'); el.className = `toast ${type}`; el.setAttribute('role', type === 'error' ? 'alert' : 'status'); el.textContent = message; toastRoot.appendChild(el); setTimeout(() => el.remove(), 3800);
}
function openModal(html, wide = false) { modalRoot.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`; document.body.style.overflow = 'hidden'; }
function closeModal() { modalRoot.innerHTML = ''; document.body.style.overflow = ''; bk = null; }
const modalShell = (title, body, foot = '') => `<div class="modal-head"><h2>${esc(title)}</h2><button class="modal-close" data-action="close-modal" aria-label="Fechar">${ic('x')}</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}`;
const saveCompare = () => { lsSet('deu_regua_compare', JSON.stringify([...state.compare])); updateNav(); };

/* ---------- rotas ---------- */
function routeFromHash() { const n = (location.hash || '').replace(/^#/, ''); return { name: TOP.includes(n) ? n : 'discover', id: null }; }
function go(name, id = null, replace = false) {
  route = { name, id };
  try { history[replace ? 'replaceState' : 'pushState']({ name, id }, '', !id && TOP.includes(name) ? '#' + name : undefined); }
  catch (_) { try { history.pushState({ name, id }, ''); } catch (__) {} }
  return renderRoute();
}
window.addEventListener('popstate', e => { route = e.state && e.state.name ? e.state : routeFromHash(); renderRoute(); });
window.addEventListener('hashchange', () => { const r = routeFromHash(); if (r.name !== route.name) { route = r; renderRoute(); } });

function updateNav() {
  const cur = route.name;
  const links = [['discover', 'Descobrir'], ['compare', `Comparar${state.compare.size ? ` <span class="count">${state.compare.size}</span>` : ''}`], ['plans', 'Planos']];
  if (state.me?.role === 'customer') links.push(['appointments', 'Agendamentos'], ['profile', 'Perfil']);
  if (state.me?.role === 'owner') links.push(['owner', 'Minha barbearia'], ['profile', 'Conta']);
  if (state.me?.role === 'admin') links.push(['admin', 'Admin']);
  const active = (cur === 'shop' || cur === 'barber') ? 'discover' : cur;
  navEl.innerHTML = links.map(([r, l]) => `<a class="nav-link ${active === r ? 'active' : ''}" href="#${r}" data-go="${r}">${l}</a>`).join('');
  const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const themeBtn = `<button class="icon-btn" data-action="theme" aria-label="Alternar tema claro e escuro">${ic(dark ? 'sun' : 'moon')}</button>`;
  accountArea(themeBtn);
}
function accountArea(themeBtn) {
  accountEl.innerHTML = themeBtn + (state.me
    ? `<a href="#profile" data-go="profile" class="account-chip"><span class="avatar-sm">${esc(initials(state.me.name))}</span><div><strong>${esc(state.me.name.split(' ')[0])}</strong><small>${roleLabel(state.me.role)}</small></div></a><button class="btn sm ghost" data-action="logout">Sair</button>`
    : `<button class="btn sm ghost" data-action="auth">Entrar</button><button class="btn sm primary" data-action="auth" data-tab="register">Criar conta</button>`);
}

async function renderRoute() {
  navEl.classList.remove('open'); updateNav(); window.scrollTo({ top: 0, behavior: 'instant' }); appEl.innerHTML = loader();
  try {
    const { name, id } = route;
    if (name === 'discover') return await renderDiscover();
    if (name === 'shop' && id) return await renderShop(id);
    if (name === 'barber' && id) return await renderBarber(id);
    if (name === 'compare') return await renderCompare();
    if (name === 'appointments') return await renderAppointments();
    if (name === 'profile') return await renderProfile();
    if (name === 'owner') return await renderOwner();
    if (name === 'admin') return await renderAdmin();
    if (name === 'plans') return await renderPlans();
    return go('discover', null, true);
  } catch (e) {
    console.error(e); appEl.innerHTML = `<section class="page narrow">${empty('scissors', 'Não foi possível carregar', e.message, '<button class="btn dark" data-go="discover">Voltar ao início</button>')}</section>`;
  }
}

/* ---------- localização ---------- */
const PLACES = [['Centro', -19.9208, -43.9378], ['Savassi', -19.9372, -43.9344], ['Funcionários', -19.9310, -43.9370], ['Lourdes', -19.9340, -43.9440], ['Santa Efigênia', -19.9260, -43.9220], ['Pampulha', -19.8519, -43.9690], ['Buritis', -19.9760, -43.9590], ['Sion', -19.9560, -43.9300]];
async function setLocation(lat, lng, name) {
  state.loc = lat == null ? null : { lat, lng, name };
  state.filters.lat = lat ?? ''; state.filters.lng = lng ?? '';
  lsSet('deu_regua_loc', JSON.stringify(state.loc));
  if (state.me?.role === 'customer') { try { state.me = (await api('/api/profile', { method: 'PUT', body: { lat, lng, locationName: name || '' } })).user; } catch (_) {} }
}
function locationModal() {
  openModal(modalShell('Onde você está?', `<p class="muted" style="margin-bottom:16px">A distância até cada barbearia é calculada a partir deste ponto. Nada sai do seu navegador.</p>
    <div class="loc-grid">${PLACES.map(([n, la, ln]) => `<button class="opt ${state.loc?.name === 'Belo Horizonte · ' + n ? 'on' : ''}" data-action="set-place" data-name="${esc(n)}" data-lat="${la}" data-lng="${ln}"><span>${ic('pin')}</span><strong>${esc(n)}</strong></button>`).join('')}</div>
    <div class="form-actions" style="justify-content:space-between"><button class="btn light" data-action="gps">${ic('locate')} Usar GPS do aparelho</button>${state.loc ? '<button class="btn ghost" data-action="clear-loc">Remover localização</button>' : ''}</div>`));
}
function gps(fromProfile) {
  if (!navigator.geolocation) { toast('Este navegador não oferece geolocalização.', 'error'); return; }
  toast('Pedindo sua localização…');
  navigator.geolocation.getCurrentPosition(async pos => {
    const la = Number(pos.coords.latitude.toFixed(6)), ln = Number(pos.coords.longitude.toFixed(6));
    await setLocation(la, ln, 'Localização atual');
    const pf = $('profileForm'); if (pf) { pf.elements.lat.value = la; pf.elements.lng.value = ln; if (!pf.elements.locationName.value) pf.elements.locationName.value = 'Localização atual'; }
    const sf = $('shopCreateForm'); if (sf) { sf.elements.lat.value = la; sf.elements.lng.value = ln; }
    closeModal(); toast('Localização atualizada.'); if (route.name === 'discover') renderDiscover();
  }, err => toast(err.code === 1 ? 'Permissão negada. Escolha um bairro na lista.' : 'Não foi possível obter o GPS. Escolha um bairro na lista.', 'error'), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

/* ---------- cartões ---------- */
function shopCard(s) {
  const compared = state.compare.has(s.id), fav = isFavShop(s.id);
  const where = s.district ? `${esc(s.district)} · ${esc(s.city)}` : `${esc(s.city)}, ${esc(s.state)}`;
  const people = (s.barberList || []).slice(0, 4);
  return `<article class="shop-card">
    <div class="shop-photo" data-go="shop:${s.id}"><img src="${esc(img(s.photo))}" alt="Fachada de ${esc(s.name)}" loading="lazy">
      ${s.featured ? `<span class="badge gold">${ic('star', 'fill')} Destaque</span>` : ''}
      <button class="fav ${fav ? 'on' : ''}" data-action="favorite-shop" data-id="${s.id}" aria-label="${fav ? 'Remover dos favoritos' : 'Favoritar'}" aria-pressed="${fav}">${ic('heart', fav ? 'fill' : '')}</button>
      ${s.distanceKm != null ? `<span class="dist">${ic('pin')} ${km(s.distanceKm)}</span>` : ''}</div>
    <div class="shop-body">
      <div class="shop-title"><div><h3><a href="#" data-go="shop:${s.id}">${esc(s.name)}</a></h3><div class="loc">${where}</div></div>${starRow(s.rating)}</div>
      <div class="tags">${tags([...(s.ambienceStyles || []).slice(0, 2), ...(s.specialties || []).slice(0, 2)])}</div>
      ${s.matchedBarbers?.length && state.filters.q ? `<div class="muted sm">${ic('scissors')} ${s.matchedBarbers.map(b => esc(b.name)).join(', ')}</div>` : ''}
      <div class="shop-meta"><div class="price-from"><small>a partir de</small><strong>${money(s.minPrice)}</strong></div>
        <div class="inline" style="gap:10px;flex-wrap:nowrap"><div class="stack" aria-hidden="true">${people.map(b => `<img src="${esc(avatarOf(b))}" alt="">`).join('')}</div><span class="muted sm">${s.reviewCount} aval.</span></div></div>
      <div class="shop-actions"><button class="btn dark" data-go="shop:${s.id}">Ver perfil</button><button class="btn light" data-action="toggle-compare" data-id="${s.id}">${compared ? `${ic('check')} Comparando` : `${ic('scale')} Comparar`}</button></div>
    </div></article>`;
}

/* ---------- descobrir ---------- */
const hasFilters = () => ['q', 'distance', 'price', 'service', 'rating', 'ambience'].some(k => state.filters[k] !== '') || state.filters.sort !== 'match';
let searchToken = 0;
function drawFilters() {
  const f = state.filters, sel = (name, cur, opts, any) => `<div class="field"><label for="f-${name}">${any[0]}</label><select id="f-${name}" data-filter="${name}"><option value="">${any[1]}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  $('filters').innerHTML = `
    <div class="filter-row"><span class="filter-label">Estilo</span><div class="chips"><button class="chip ${f.service === '' ? 'on' : ''}" data-filter-set="service" data-value="">Todos</button>${state.meta.cuts.map(c => `<button class="chip ${f.service === c ? 'on' : ''}" data-filter-set="service" data-value="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
    <div class="filter-row"><span class="filter-label">Distância</span><div class="seg" role="group" aria-label="Distância máxima">${[['', 'Todas'], ['2', '2 km'], ['5', '5 km'], ['10', '10 km'], ['20', '20 km'], ['50', '50 km']].map(([v, l]) => `<button class="${String(f.distance) === v ? 'on' : ''}" data-filter-set="distance" data-value="${v}">${l}</button>`).join('')}</div>${!state.loc ? '<button class="btn sm light" data-action="location">Definir localização</button>' : ''}</div>
    <div class="filter-selects">${sel('price', f.price, [30, 40, 50, 70, 100, 150].map(v => [v, 'Até ' + money(v)]), ['Preço máximo', 'Qualquer'])}${sel('rating', f.rating, [3, 4, 4.5].map(v => [v, v + '+ estrelas']), ['Avaliação', 'Qualquer'])}${sel('ambience', f.ambience, state.meta.ambiences.map(v => [v, v]), ['Ambiente', 'Todos'])}${sel('sort', f.sort, [['rating', 'Melhor avaliação'], ['distance', 'Mais perto'], ['price', 'Menor preço']], ['Ordenar', 'Mais compatíveis'])}</div>`;
}
async function drawResults() {
  const tok = ++searchToken, p = new URLSearchParams();
  Object.entries(state.filters).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); });
  const data = await api(`/api/search?${p}`); if (tok !== searchToken) return;
  const n = data.results.length;
  $('resultsHead').innerHTML = `<strong>${n} ${n === 1 ? 'barbearia' : 'barbearias'}</strong><span>${data.location.lat != null ? `Distâncias a partir de ${esc(state.loc?.name || 'sua localização')}` : 'Defina sua localização para ver distâncias'}</span>${hasFilters() ? '<button class="btn sm ghost" data-action="clear-filters" style="color:var(--ink)">Limpar filtros</button>' : ''}`;
  $('resultsGrid').innerHTML = n ? `<div class="results-grid">${data.results.map(shopCard).join('')}</div>` : empty('search', 'Nada com essa combinação', 'Amplie a distância, suba o preço máximo ou tire algum filtro.', '<button class="btn dark" data-action="clear-filters">Limpar filtros</button>');
}
async function renderDiscover() {
  const c = state.meta.counts || {};
  appEl.innerHTML = `<section class="page">
    <div class="sign"><div class="hero">
      <div class="hero-copy">
        <span class="eyebrow">Barbearias e barbeiros · Belo Horizonte</span>
        <h1>Corte bom é o que <em>dá régua.</em></h1>
        <p class="lead">Compare estilo, distância, preço e nota. Escolha o barbeiro, veja o portfólio e marque o horário sem ligar para ninguém.</p>
        <form class="hero-search" id="heroSearch" role="search">${ic('search')}<input id="searchQ" type="search" value="${esc(state.filters.q)}" placeholder="Degradê, João, barba, freestyle…" aria-label="Buscar barbearia ou barbeiro" autocomplete="off"><button class="btn primary" type="submit">Buscar</button></form>
        <button class="hero-loc" data-action="location">${ic('pin')}<span>${esc(state.loc?.name || 'Definir minha localização')}</span></button>
      </div>
      <div class="hero-art" aria-hidden="true"><div class="pole-wrap"><div class="pole-cap"></div><div class="pole"></div><div class="pole-cap bottom"></div></div><img class="hero-logo" src="${LOGO}" alt=""></div>
      <div class="hero-ruler" aria-hidden="true"><div class="ruler on-sign"></div><div class="labels"><span>0 km</span><span>2</span><span>5</span><span>10</span><span>20</span><span>50 km</span></div></div>
      <div class="stats-strip"><div><strong>${c.shops ?? '—'}</strong><span>barbearias ativas</span></div><div><strong>${c.barbers ?? '—'}</strong><span>profissionais</span></div><div><strong>${c.rating ? num1(c.rating) : '—'}</strong><span>nota média</span></div><div><strong>${c.reviews ?? '—'}</strong><span>avaliações reais</span></div></div>
    </div></div>
    <div id="filters" class="filters"></div>
    <div><div class="results-toolbar" id="resultsHead"></div><div id="resultsGrid" style="margin-top:18px">${loader()}</div></div>
  </section>`;
  drawFilters();
  let t; $('searchQ').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { state.filters.q = e.target.value; drawResults(); }, 220); });
  $('heroSearch').addEventListener('submit', e => { e.preventDefault(); state.filters.q = $('searchQ').value; drawResults(); $('filters').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  await drawResults();
}

/* ---------- barbearia ---------- */
function reviewList(list, withBarber = true) {
  return list.length ? list.map(r => `<div class="review"><div class="av">${esc(initials(r.userName))}</div><div><div class="review-head"><strong>${esc(r.userName)}</strong>${starRow(r.rating)}</div><div class="muted sm">${shortDate(r.createdAt)}${withBarber && r.barberName ? ` · com ${esc(r.barberName)}` : ''}</div><p>${esc(r.comment || 'Sem comentário.')}</p></div></div>`).join('') : '<p class="muted">Ainda não há avaliações.</p>';
}
function ratingSummary(shop) {
  const total = shop.reviews.length; if (!total) return '';
  return `<div class="rating-summary"><div class="rating-big"><strong>${num1(shop.rating)}</strong><span class="stars">${'★'.repeat(Math.round(shop.rating))}</span><div class="muted sm" style="margin-top:6px">${total} ${total === 1 ? 'avaliação' : 'avaliações'}</div></div><div class="hist">${[5, 4, 3, 2, 1].map(n => { const c = shop.reviews.filter(r => r.rating === n).length; return `<div><span>${n}★</span><div class="track"><div class="fill" style="width:${Math.round(c / total * 100)}%"></div></div><span>${c}</span></div>`; }).join('')}</div></div>`;
}
async function renderShop(shopId) {
  const q = new URLSearchParams(); if (state.filters.lat !== '') q.set('lat', state.filters.lat); if (state.filters.lng !== '') q.set('lng', state.filters.lng);
  const { shop } = await api(`/api/shops/${shopId}?${q}`);
  const fav = isFavShop(shop.id), cmp = state.compare.has(shop.id);
  appEl.innerHTML = `<section class="page">
    <button class="back" data-action="back">${ic('back')} Voltar</button>
    <div class="cover"><img src="${esc(img(shop.photo))}" alt="Fachada de ${esc(shop.name)}"><div class="cover-info"><div style="min-width:0">${shop.featured ? `<span class="badge gold">${ic('star', 'fill')} Em destaque</span>` : ''}<h1>${esc(shop.name)}</h1><p>${esc(shop.description)}</p>
      <div class="cover-meta">${starRow(shop.rating)}<span>${shop.reviewCount} avaliações</span>${shop.distanceKm != null ? `<span>${ic('pin')} ${km(shop.distanceKm)}</span>` : ''}<span>${esc(shop.address)}, ${esc(shop.city)}</span></div></div>
      <div class="cover-actions"><button class="btn ghost" data-action="favorite-shop" data-id="${shop.id}">${ic('heart', fav ? 'fill' : '')} ${fav ? 'Favoritada' : 'Favoritar'}</button><button class="btn primary" data-action="book" data-shop="${shop.id}">Agendar agora</button></div></div></div>
    <div class="detail-grid"><div class="detail-main">
      <div><div class="section-title"><div><h2>Serviços e preços</h2><p>Escolha o serviço antes de reservar o horário.</p></div></div><div class="rows">${shop.services.map(s => `<div class="row"><div class="grow"><h4>${esc(s.name)}</h4><p>${esc(s.description)} · ${s.duration} min</p><div class="tags" style="margin-top:8px">${tags(s.styles)}</div></div><div class="price-wrap"><span class="price">${money(s.price)}</span><button class="btn sm dark" data-action="book" data-shop="${shop.id}" data-service="${s.id}">Agendar</button></div></div>`).join('') || '<p class="muted">Nenhum serviço cadastrado.</p>'}</div></div>
      <div><div class="section-title"><div><h2>Profissionais</h2><p>Escolha pelo estilo, pelo portfólio e pela nota.</p></div></div><div class="barber-grid">${shop.barbers.map(b => `<a class="barber-card" href="#" data-go="barber:${b.id}"><img src="${esc(avatarOf(b))}" alt="${esc(b.name)}" loading="lazy"><div><h4>${esc(b.name)}</h4><div class="muted sm">${starRow(b.rating)} · ${b.reviewCount} aval.</div><div class="tags">${tags(b.specialties, 3)}</div></div></a>`).join('') || '<p class="muted">Nenhum barbeiro cadastrado.</p>'}</div></div>
      <div><div class="section-title"><div><h2>Trabalhos reais</h2><p>Portfólio publicado pelos profissionais.</p></div></div>${shop.portfolio.length ? `<div class="portfolio-grid">${shop.portfolio.map(p => `<div class="portfolio-item"><img src="${esc(img(p.imageUrl))}" alt="${esc(p.title)}" loading="lazy"><span>${esc(p.title)}</span></div>`).join('')}</div>` : '<p class="muted">Nenhuma foto cadastrada ainda.</p>'}</div>
      <div><div class="section-title"><div><h2>Avaliações</h2><p>Experiências de clientes depois do atendimento.</p></div></div>${ratingSummary(shop)}${reviewList(shop.reviews)}</div>
    </div>
    <aside class="side-card"><span class="eyebrow">Informações</span><h3>${esc(shop.name)}</h3>
      <dl><div><dt>Ambiente</dt><dd class="tags">${tags(shop.ambienceStyles)}</dd></div><div><dt>Faixa de preço</dt><dd class="mono">${money(shop.minPrice)} a ${money(shop.maxPrice)}</dd></div><div><dt>Endereço</dt><dd>${esc(shop.address)}<br>${esc(shop.city)} - ${esc(shop.state)} · ${esc(shop.zip)}</dd></div><div><dt>Contato</dt><dd class="mono">${esc(shop.phone || 'Não informado')}</dd></div></dl>
      <div class="ruler on-sign" aria-hidden="true"></div>
      <div style="display:grid;gap:8px"><button class="btn primary block" data-action="book" data-shop="${shop.id}">Escolher horário</button><button class="btn light block" data-action="toggle-compare" data-id="${shop.id}">${cmp ? `${ic('check')} Na comparação` : `${ic('scale')} Adicionar à comparação`}</button><a class="btn light block" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}">${ic('ext')} Abrir no mapa</a></div>
    </aside></div></section>`;
}

async function renderBarber(barberId) {
  const { barber, services } = await api(`/api/barbers/${barberId}`);
  const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], fav = isFavBarber(barber.id), sc = barber.schedule || {};
  appEl.innerHTML = `<section class="page narrow">
    <button class="back" data-action="back">${ic('back')} Voltar</button>
    <div class="panel"><div class="profile-head"><img src="${esc(avatarOf(barber))}" alt="${esc(barber.name)}"><div><span class="eyebrow">Profissional · ${esc(barber.shop.name)}</span><h1>${esc(barber.name)}</h1><div class="inline">${starRow(barber.rating)}<span class="muted">${barber.reviewCount} avaliações</span></div><p class="muted" style="margin:12px 0">${esc(barber.bio)}</p><div class="tags">${tags(barber.specialties)}</div>
      <div class="inline" style="margin-top:18px"><button class="btn primary" data-action="book" data-shop="${barber.shop.id}" data-barber="${barber.id}">Agendar com ${esc(barber.name.split(' ')[0])}</button><button class="btn light" data-action="favorite-barber" data-id="${barber.id}">${ic('heart', fav ? 'fill' : '')} ${fav ? 'Favorito' : 'Favoritar'}</button></div></div></div>
      <div class="divider"></div>
      <div class="section-title"><div><h3>Agenda semanal</h3><p class="mono">${esc(sc.start)} às ${esc(sc.end)}</p></div></div><div class="week">${days.map((d, i) => `<span class="${(sc.days || []).includes(i) ? 'on' : ''}">${d}</span>`).join('')}</div>
      <div class="divider"></div>
      <div class="stat-grid"><div class="stat"><small>Barbearia</small><strong class="sm">${esc(barber.shop.name)}</strong></div><div class="stat"><small>Serviços a partir de</small><strong>${services.length ? money(Math.min(...services.map(s => s.price))) : '—'}</strong></div></div>
    </div>
    <div><div class="section-title"><div><h2>Portfólio</h2></div></div>${barber.portfolio.length ? `<div class="portfolio-grid">${barber.portfolio.map(p => `<div class="portfolio-item"><img src="${esc(img(p.imageUrl))}" alt="${esc(p.title)}" loading="lazy"><span>${esc(p.title)}</span></div>`).join('')}</div>` : empty('camera', 'Sem fotos ainda', 'Este profissional ainda não publicou trabalhos.')}</div>
    <div><div class="section-title"><div><h2>Avaliações</h2></div></div>${reviewList(barber.reviews, false)}</div></section>`;
}

/* ---------- agendamento ---------- */
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], MON = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function nextDays(n = 21) {
  const base = new Date(); return Array.from({ length: n }, (_, i) => { const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i); return { ymd: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, dow: d.getDay(), day: d.getDate(), wd: i === 0 ? 'Hoje' : WD[d.getDay()], mon: MON[d.getMonth()] }; });
}
async function bookingModal(shopId, preBarber = '', preService = '') {
  if (!state.me) { showAuth('login', () => bookingModal(shopId, preBarber, preService)); return; }
  if (state.me.role !== 'customer') { toast('Agendamentos são feitos por contas de cliente.', 'error'); return; }
  const { shop } = await api(`/api/shops/${shopId}`);
  bk = { shop, barberId: preBarber || (shop.barbers.length === 1 ? shop.barbers[0].id : ''), serviceId: preService || (shop.services.length === 1 ? shop.services[0].id : ''), date: '', time: '', slots: null, loading: false, tok: 0, auto: true };
  bkPickDate(); drawBooking(true); bkLoad();
}
function bkWorks(ymdStr) { const b = bk.shop.barbers.find(x => x.id === bk.barberId); if (!b) return true; const [y, m, d] = ymdStr.split('-').map(Number); return (b.schedule?.days || []).map(Number).includes(new Date(y, m - 1, d).getDay()); }
function bkPickDate() { const ds = nextDays(); if (!bk.date || !bkWorks(bk.date)) bk.date = (ds.find(d => bkWorks(d.ymd)) || ds[0]).ymd; }
async function bkLoad() {
  bk.time = ''; bk.slots = null;
  if (!bk.barberId || !bk.serviceId || !bk.date) { drawBooking(); return; }
  const tok = ++bk.tok; bk.loading = true; drawBooking();
  try {
    const d = await api(`/api/shops/${bk.shop.id}/slots?barberId=${encodeURIComponent(bk.barberId)}&serviceId=${encodeURIComponent(bk.serviceId)}&date=${bk.date}`); if (!bk || tok !== bk.tok) return; bk.slots = d.slots;
    if (!d.slots.length && bk.auto) { const nx = nextDays().find(x => x.ymd > bk.date && bkWorks(x.ymd)); if (nx) { bk.date = nx.ymd; return bkLoad(); } }
  } catch (e) { if (bk) { bk.slots = []; toast(e.message, 'error'); } }
  if (bk) { bk.loading = false; drawBooking(); }
}
function drawBooking(first) {
  if (!bk) return;
  const { shop } = bk, barber = shop.barbers.find(b => b.id === bk.barberId), service = shop.services.find(s => s.id === bk.serviceId);
  const body = `
    <div class="step"><div class="step-head"><i>1</i><h3>Profissional</h3></div><div class="opt-grid">${shop.barbers.map(b => `<button type="button" class="opt ${bk.barberId === b.id ? 'on' : ''}" data-action="bk-barber" data-id="${b.id}"><img src="${esc(avatarOf(b))}" alt=""><span><strong>${esc(b.name)}</strong><small>${esc((b.specialties || []).slice(0, 2).join(' · '))}</small></span></button>`).join('')}</div></div>
    <div class="step"><div class="step-head"><i>2</i><h3>Serviço</h3></div><div class="opt-grid">${shop.services.map(s => `<button type="button" class="opt ${bk.serviceId === s.id ? 'on' : ''}" data-action="bk-service" data-id="${s.id}"><span><strong>${esc(s.name)}</strong><small>${s.duration} min</small></span><span class="p">${money(s.price)}</span></button>`).join('')}</div></div>
    <div class="step"><div class="step-head"><i>3</i><h3>Dia</h3></div><div class="dates">${nextDays().map(d => `<button type="button" class="date-btn ${bk.date === d.ymd ? 'on' : ''}" data-action="bk-date" data-date="${d.ymd}" ${bkWorks(d.ymd) ? '' : 'disabled'} aria-label="${d.wd} ${d.day} ${d.mon}"><small>${d.wd}</small><strong>${d.day}</strong><small>${d.mon}</small></button>`).join('')}</div></div>
    <div class="step" style="margin-bottom:0"><div class="step-head"><i>4</i><h3>Horário</h3></div>${!barber || !service ? '<p class="muted">Escolha o profissional e o serviço para ver os horários.</p>' : bk.loading ? '<p class="muted">Buscando horários…</p>' : bk.slots && bk.slots.length ? `<div class="slot-grid">${bk.slots.map(s => `<button type="button" class="slot-btn ${bk.time === s.time ? 'selected' : ''}" data-action="select-slot" data-time="${s.time}">${s.time}</button>`).join('')}</div>` : '<p class="muted">Sem horários livres nesse dia. Tente outra data.</p>'}</div>`;
  const when = bk.time ? `${bk.date.split('-').reverse().slice(0, 2).join('/')} às ${bk.time}` : 'Escolha um horário';
  const foot = `<div class="summary"><b>${service ? esc(service.name) : 'Seu agendamento'}</b>${barber ? esc(barber.name) : 'Sem profissional'} · ${esc(when)}${service ? ` · <span class="mono">${money(service.price)}</span>` : ''}</div><button class="btn primary" data-action="bk-confirm" ${bk.time ? '' : 'disabled'}>Confirmar agendamento</button>`;
  if (first || !modalRoot.querySelector('.modal-body')) { openModal(modalShell(`Agendar em ${shop.name}`, body, foot), true); return; }
  const mb = modalRoot.querySelector('.modal-body'), top = mb.scrollTop, ds = modalRoot.querySelector('.dates'), left = ds ? ds.scrollLeft : 0;
  mb.innerHTML = body; modalRoot.querySelector('.modal-foot').innerHTML = foot; mb.scrollTop = top; const ds2 = modalRoot.querySelector('.dates'); if (ds2) ds2.scrollLeft = left;
}

/* ---------- comparar ---------- */
async function renderCompare() {
  const ids = [...state.compare];
  const head = '<div class="page-head"><div><span class="eyebrow">Até 3 barbearias</span><h1>Comparar</h1><p>Preço, distância, nota, ambiente e equipe lado a lado.</p></div><button class="btn light" data-go="discover">' + ic('plus') + ' Adicionar outra</button></div>';
  if (!ids.length) { appEl.innerHTML = `<section class="page">${head}${empty('scale', 'Sua comparação está vazia', 'Toque em “Comparar” nos cartões da busca para montar a tabela.', '<button class="btn dark" data-go="discover">Descobrir barbearias</button>')}</section>`; return; }
  const shops = (await Promise.all(ids.map(async id => { try { return (await api(`/api/shops/${id}?${new URLSearchParams(state.filters.lat !== '' ? { lat: state.filters.lat, lng: state.filters.lng } : {})}`)).shop; } catch { return null; } }))).filter(Boolean);
  if (shops.length !== ids.length) { state.compare = new Set(shops.map(s => s.id)); saveCompare(); }
  const bestR = Math.max(...shops.map(s => s.rating)), bestP = Math.min(...shops.map(s => s.minPrice)), dists = shops.map(s => s.distanceKm).filter(v => v != null), bestD = dists.length ? Math.min(...dists) : null;
  const rows = [
    ['Avaliação', s => `<span class="${shops.length > 1 && s.rating === bestR ? 'best' : ''}">${starRow(s.rating)} <span class="muted">(${s.reviewCount})</span></span>`],
    ['A partir de', s => `<span class="${shops.length > 1 && s.minPrice === bestP ? 'best' : ''} mono"><b>${money(s.minPrice)}</b></span> <span class="muted mono">até ${money(s.maxPrice)}</span>`],
    ['Distância', s => s.distanceKm != null ? `<span class="${shops.length > 1 && s.distanceKm === bestD ? 'best' : ''} mono"><b>${km(s.distanceKm)}</b></span>` : '<span class="muted">Defina sua localização</span>'],
    ['Ambiente', s => `<div class="tags">${tags(s.ambienceStyles)}</div>`], ['Profissionais', s => s.barbers.map(b => esc(b.name)).join('<br>')],
    ['Especialidades', s => `<div class="tags">${tags([...new Set(s.barbers.flatMap(b => b.specialties || []))])}</div>`],
    ['Serviços', s => s.services.slice(0, 5).map(x => `${esc(x.name)} <b class="mono">${money(x.price)}</b>`).join('<br>')], ['Endereço', s => `${esc(s.address)}<br><span class="muted">${esc(s.city)} - ${esc(s.state)}</span>`]
  ];
  appEl.innerHTML = `<section class="page">${head}<div class="table-wrap"><table class="compare-table"><thead><tr><th>Critério</th>${shops.map(s => `<th><div class="compare-shop"><img src="${esc(img(s.photo))}" alt=""><strong>${esc(s.name)}</strong><button class="btn sm ghost" style="color:var(--ink);width:fit-content" data-action="toggle-compare" data-id="${s.id}">Remover</button></div></th>`).join('')}</tr></thead><tbody>${rows.map(([l, fn]) => `<tr><td>${l}</td>${shops.map(s => `<td>${fn(s)}</td>`).join('')}</tr>`).join('')}<tr><td>Ação</td>${shops.map(s => `<td><button class="btn primary block" data-action="book" data-shop="${s.id}">Agendar</button><button class="btn light block" style="margin-top:8px" data-go="shop:${s.id}">Ver perfil</button></td>`).join('')}</tr></tbody></table></div></section>`;
}

/* ---------- agendamentos do cliente ---------- */
async function renderAppointments() {
  if (!state.me) { appEl.innerHTML = `<section class="page narrow">${empty('calendar', 'Entre para ver seus horários', 'Acesse sua conta de cliente para consultar, cancelar e avaliar atendimentos.', '<button class="btn dark" data-action="auth">Entrar</button>')}</section>`; return; }
  if (state.me.role !== 'customer') { appEl.innerHTML = `<section class="page narrow">${empty('calendar', 'Área de clientes', 'Use a área da barbearia para gerenciar os atendimentos do estabelecimento.')}</section>`; return; }
  const { appointments } = await api('/api/appointments/mine'), now = new Date();
  const upcoming = appointments.filter(a => new Date(a.start) > now && a.status !== 'cancelled').reverse(), history = appointments.filter(a => !upcoming.includes(a));
  const card = a => { const can = ['pending', 'confirmed'].includes(a.status) && new Date(a.start) > now; return `<div class="ticket"><div class="ticket-date"><span>${esc(F.mon.format(new Date(a.start)).replace('.', ''))}</span><b>${F.day.format(new Date(a.start))}</b><span>${F.t.format(new Date(a.start))}</span></div><div class="ticket-body"><div class="ticket-top"><div><h3>${esc(a.shop?.name || 'Barbearia')}</h3><div class="muted">${esc(a.service?.name || 'Serviço')} com ${esc(a.barber?.name || 'Profissional')}${a.service ? ` · <span class="mono">${money(a.service.price)}</span>` : ''}</div></div><span class="status ${a.status}">${statusLabel(a.status)}</span></div>
    <div class="inline"><button class="btn sm light" data-go="shop:${a.shopId}">Ver barbearia</button>${can ? `<button class="btn sm danger" data-action="cancel-appointment" data-id="${a.id}">Cancelar</button>` : ''}${a.status === 'completed' && !a.review ? `<button class="btn sm primary" data-action="review" data-id="${a.id}" data-shop="${esc(a.shop?.name)}" data-barber="${esc(a.barber?.name)}">${ic('star')} Avaliar</button>` : ''}${a.review ? `<span class="badge green">Avaliado ${'★'.repeat(a.review.rating)}</span>` : ''}</div></div></div>`; };
  appEl.innerHTML = `<section class="page narrow"><div class="page-head"><div><span class="eyebrow">Sua agenda</span><h1>Meus agendamentos</h1><p>Próximos horários e histórico de atendimentos.</p></div><button class="btn dark" data-go="discover">${ic('plus')} Novo agendamento</button></div>
    <div><div class="section-title"><h2>Próximos</h2></div>${upcoming.length ? upcoming.map(card).join('') : empty('calendar', 'Nada marcado', 'Você ainda não tem horários futuros.', '<button class="btn dark" data-go="discover">Encontrar barbearia</button>')}</div>
    <div><div class="section-title"><h2>Histórico</h2></div>${history.length ? history.map(card).join('') : '<p class="muted">Nenhum atendimento no histórico.</p>'}</div></section>`;
}
function reviewModal(id, shop, barber) {
  openModal(modalShell('Avaliar atendimento', `<p class="muted" style="margin-bottom:18px">Sua avaliação aparece no perfil de <strong>${esc(shop)}</strong> e no de <strong>${esc(barber)}</strong>.</p><form id="reviewForm"><input type="hidden" name="rating" id="ratingVal" value="5"><div class="field"><label>Nota</label><div class="stars-input" role="radiogroup" aria-label="Nota">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="on" data-action="rate" data-n="${n}" aria-label="${n} estrelas">★</button>`).join('')}</div></div><div class="field" style="margin-top:16px"><label for="rvComment">Comentário</label><textarea id="rvComment" name="comment" placeholder="Conte como foi sua experiência…"></textarea></div><div class="form-actions"><button type="button" class="btn light" data-action="close-modal">Cancelar</button><button class="btn primary">Publicar avaliação</button></div></form>`));
  $('reviewForm').addEventListener('submit', async e => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget).entries()); body.appointmentId = id; try { await api('/api/reviews', { method: 'POST', body }); closeModal(); toast('Avaliação publicada. Obrigado!'); renderAppointments(); } catch (err) { toast(err.message, 'error'); } });
}

/* ---------- perfil ---------- */
async function renderProfile() {
  if (!state.me) { appEl.innerHTML = `<section class="page narrow">${empty('user', 'Sua conta no Deu Régua', 'Entre ou crie uma conta para salvar preferências, favoritos e agendamentos.', '<button class="btn dark" data-action="auth">Entrar ou criar conta</button>')}</section>`; return; }
  let favorites = [];
  if (state.me.role === 'customer') favorites = (await Promise.all((state.me.profile?.favoriteShopIds || []).map(async id => { try { return (await api(`/api/shops/${id}`)).shop; } catch { return null; } }))).filter(Boolean);
  const p = state.me.profile || {}, cust = state.me.role === 'customer';
  appEl.innerHTML = `<section class="page narrow"><div class="page-head"><div><span class="eyebrow">${roleLabel(state.me.role)}</span><h1>Minha conta</h1><p>Seus dados${cust ? ', localização e preferências' : ''}.</p></div></div>
    <div class="panel"><form id="profileForm"><div class="form-grid"><div class="field"><label for="pfName">Nome</label><input id="pfName" name="name" value="${esc(state.me.name)}" required></div><div class="field"><label for="pfPhone">Telefone</label><input id="pfPhone" name="phone" value="${esc(state.me.phone || '')}"></div><div class="field span-2"><label for="pfMail">E-mail</label><input id="pfMail" value="${esc(state.me.email)}" disabled></div>
    ${cust ? `<div class="field span-2"><label for="pfLoc">Localização</label><div class="inline" style="flex-wrap:nowrap"><input id="pfLoc" name="locationName" value="${esc(p.locationName || '')}" placeholder="Ex.: Savassi, Belo Horizonte"><button type="button" class="btn light" data-action="location">${ic('pin')} Escolher</button></div></div><input type="hidden" name="lat" value="${esc(p.lat ?? '')}"><input type="hidden" name="lng" value="${esc(p.lng ?? '')}">
    <div class="field"><label for="pfMin">Preço mínimo</label><input id="pfMin" type="number" name="priceMin" min="0" step="5" value="${esc(p.priceMin ?? 0)}"></div><div class="field"><label for="pfMax">Preço máximo</label><input id="pfMax" type="number" name="priceMax" min="0" step="5" value="${esc(p.priceMax ?? 100)}"></div>
    <div class="field span-2"><label for="pfCuts">Cortes preferidos</label><input id="pfCuts" name="preferredCuts" value="${esc((p.preferredCuts || []).join(', '))}" placeholder="Degradê, Freestyle, Barba"><span class="hint">Eles sobem na ordenação “Mais compatíveis”.</span></div><div class="field span-2"><label for="pfAmb">Ambientes preferidos</label><input id="pfAmb" name="preferredAmbience" value="${esc((p.preferredAmbience || []).join(', '))}" placeholder="Moderno, Clássico, Tranquilo"></div>` : ''}</div><div class="form-actions"><button class="btn dark">Salvar alterações</button></div></form></div>
    ${cust ? `<div><div class="section-title"><div><h2>Favoritas</h2><p>Seus lugares salvos.</p></div></div>${favorites.length ? `<div class="results-grid">${favorites.map(shopCard).join('')}</div>` : empty('heart', 'Nenhuma favorita ainda', 'Toque no coração de uma barbearia para guardá-la aqui.')}</div>` : ''}</section>`;
  $('profileForm').addEventListener('submit', async e => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget).entries()); try { state.me = (await api('/api/profile', { method: 'PUT', body })).user; updateNav(); toast('Perfil atualizado.'); renderProfile(); } catch (err) { toast(err.message, 'error'); } });
}

/* ---------- dono da barbearia ---------- */
const OWNER_TABS = [['overview', 'Visão geral', 'chart'], ['appointments', 'Agenda', 'calendar'], ['barbers', 'Barbeiros', 'user'], ['services', 'Serviços', 'scissors'], ['portfolio', 'Portfólio', 'camera'], ['reviews', 'Avaliações', 'star'], ['shop', 'Perfil da loja', 'store'], ['reports', 'Relatórios', 'chart'], ['plan', 'Plano', 'shield']];
async function renderOwner() {
  if (!state.me) { appEl.innerHTML = `<section class="page narrow">${empty('store', 'Área da barbearia', 'Entre com uma conta de estabelecimento para cadastrar profissionais, serviços e horários.', '<button class="btn dark" data-action="auth">Entrar</button>')}</section>`; return; }
  if (state.me.role !== 'owner') { appEl.innerHTML = `<section class="page narrow">${empty('shield', 'Acesso restrito', 'Esta área é destinada às contas de barbearia.')}</section>`; return; }
  const { shop } = await api('/api/owner/shop');
  if (!shop) {
    appEl.innerHTML = `<section class="page narrow"><div class="page-head"><div><span class="eyebrow">Primeiro passo</span><h1>Cadastre sua barbearia</h1><p>Crie o perfil do estabelecimento para começar a receber agendamentos.</p></div></div><div class="panel"><div class="note">A latitude e a longitude permitem calcular a distância sem API de mapas paga. Escolha um bairro para preencher automaticamente ou digite as coordenadas.</div><form id="shopCreateForm" style="margin-top:18px"><div class="form-grid"><div class="field span-2"><label for="scName">Nome do estabelecimento</label><input id="scName" name="name" required></div><div class="field span-2"><label for="scDesc">Descrição</label><textarea id="scDesc" name="description"></textarea></div><div class="field span-2"><label for="scAddr">Endereço</label><input id="scAddr" name="address"></div><div class="field"><label for="scCity">Cidade</label><input id="scCity" name="city" value="Belo Horizonte"></div><div class="field"><label for="scUf">UF</label><input id="scUf" name="state" maxlength="2" value="MG"></div><div class="field"><label for="scZip">CEP</label><input id="scZip" name="zip"></div><div class="field"><label for="scPhone">Telefone</label><input id="scPhone" name="phone"></div><div class="field span-2"><label for="presetLoc">Preencher coordenadas pelo bairro</label><select id="presetLoc"><option value="">Escolher bairro…</option>${PLACES.map(([n, la, ln]) => `<option value="${la},${ln}">${esc(n)}</option>`).join('')}</select></div><div class="field"><label for="scLat">Latitude</label><input id="scLat" name="lat" type="number" step="any" required></div><div class="field"><label for="scLng">Longitude</label><input id="scLng" name="lng" type="number" step="any" required></div><div class="field span-2"><label for="scAmb">Estilos do ambiente</label><input id="scAmb" name="ambienceStyles" placeholder="Moderno, Clássico, Premium, Street"></div></div><div class="form-actions"><button class="btn primary">Criar barbearia</button></div></form></div></section>`;
    $('shopCreateForm').addEventListener('submit', async e => { e.preventDefault(); try { await api('/api/owner/shop', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget).entries()) }); toast('Barbearia cadastrada!'); state.ownerTab = 'overview'; renderOwner(); } catch (err) { toast(err.message, 'error'); } });
    return;
  }
  const [appts, reports] = await Promise.all([api('/api/owner/appointments'), api('/api/owner/reports')]);
  const T = state.ownerTab, content = { overview: () => ownerOverview(shop, appts.appointments, reports.report), appointments: () => ownerAppointments(appts.appointments), barbers: () => ownerBarbers(shop), services: () => ownerServices(shop), portfolio: () => ownerPortfolio(shop), reviews: () => ownerReviews(shop), shop: () => ownerShopForm(shop), reports: () => ownerReports(reports.report), plan: () => ownerPlan(shop) }[T]();
  appEl.innerHTML = `<section class="page"><div class="page-head"><div><span class="eyebrow">Área da barbearia</span><h1>${esc(shop.name)}</h1><p>Perfil, equipe, agenda e desempenho em um só lugar.</p></div><button class="btn light" data-go="shop:${shop.id}">Ver perfil público ${ic('ext')}</button></div>
    <div class="dash"><nav class="sidebar" aria-label="Seções">${OWNER_TABS.map(([id, l, i]) => `<button class="side-link ${T === id ? 'active' : ''}" data-action="owner-tab" data-tab="${id}">${ic(i)} ${l}</button>`).join('')}</nav><div style="min-width:0">${content}</div></div></section>`;
}
function ownerOverview(shop, appts, r) {
  const today = ymd(Date.now()), now = new Date(), dow = now.getDay();
  const todayA = appts.filter(a => ymd(a.start) === today && a.status !== 'cancelled').sort((a, b) => new Date(a.start) - new Date(b.start));
  const pending = appts.filter(a => a.status === 'pending').length;
  const avail = (shop.barbers || []).filter(b => (b.schedule?.days || []).includes(dow) && b.active !== false).map(b => {
    const [sh, sm] = (b.schedule?.start || '09:00').split(':').map(Number), [eh, em] = (b.schedule?.end || '19:00').split(':').map(Number); let free = 0, busy = 0, pills = '';
    for (let m = sh * 60 + sm; m < eh * 60 + em; m += 30) {
      const s0 = new Date(); s0.setHours(Math.floor(m / 60), m % 60, 0, 0); const s1 = new Date(s0.getTime() + 30 * 60000);
      const ap = todayA.find(a => a.barberId === b.id && new Date(a.start) < s1 && new Date(a.end) > s0);
      ap ? busy++ : free++; pills += `<i class="${ap ? 'busy' : ''}" title="${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} ${ap ? 'ocupado' : 'livre'}"></i>`;
    }
    return `<div class="row"><div class="grow"><h4>${esc(b.name)}</h4><p class="mono">${esc(b.schedule?.start)}–${esc(b.schedule?.end)} · ${free} livres · ${busy} ocupados</p><div class="slots-mini">${pills}</div></div></div>`;
  }).join('');
  return `<div class="stat-grid"><div class="stat"><small>Hoje</small><strong>${todayA.length}</strong></div><div class="stat"><small>Pendentes</small><strong>${pending}</strong></div><div class="stat"><small>Nota média</small><strong>${r?.avgRating ? num1(r.avgRating) : '—'} ★</strong></div><div class="stat"><small>Plano</small><strong>${esc(shop.plan)}</strong></div></div>
  <div class="panel" style="margin-top:16px"><div class="section-title"><div><h2>Agenda de hoje</h2><p>Cliente, serviço e status na ordem do dia.</p></div></div>${todayA.length ? `<div class="timeline">${todayA.map(a => `<div class="tl"><time>${F.t.format(new Date(a.start))}</time><span class="dot"></span><div><h4>${esc(a.client?.name)}</h4><p class="muted sm">${esc(a.service?.name)} com ${esc(a.barber?.name)}</p></div><span class="status ${a.status}">${statusLabel(a.status)}</span></div>`).join('')}</div>` : empty('check', 'Agenda livre hoje', 'Nenhum atendimento marcado para hoje.')}
  <div class="divider"></div><div class="section-title"><div><h3>Disponibilidade por barbeiro</h3><p>Blocos de 30 minutos. Verde livre, vermelho ocupado.</p></div></div><div class="rows">${avail || '<p class="muted">Nenhum barbeiro trabalha hoje.</p>'}</div></div>`;
}
const statusSelect = (cls, a) => `<select class="${cls}" data-id="${a.id}" aria-label="Status">${['pending', 'confirmed', 'completed', 'cancelled'].map(s => `<option value="${s}" ${a.status === s ? 'selected' : ''}>${statusLabel(s)}</option>`).join('')}</select>`;
function ownerAppointments(items) {
  return `<div class="panel"><div class="section-title"><div><h2>Agendamentos</h2><p>Confirme, conclua ou cancele atendimentos.</p></div></div>${items.length ? items.map(a => `<div class="booking-card"><div class="ticket-top"><div><strong style="font-size:16px">${esc(a.client?.name || 'Cliente')}</strong><div class="booking-time" style="margin-top:6px">${dateTime(a.start)}</div><div class="muted sm" style="margin-top:4px">${esc(a.service?.name)} · ${esc(a.barber?.name)}</div></div><span class="status ${a.status}">${statusLabel(a.status)}</span></div><div style="max-width:220px">${statusSelect('owner-status', a)}</div></div>`).join('') : empty('calendar', 'Sem agendamentos', 'Os horários reservados pelos clientes aparecem aqui.')}</div>`;
}
const ownerBarbers = shop => `<div class="panel"><div class="section-title"><div><h2>Barbeiros</h2><p>Perfis, especialidades e agenda semanal.</p></div><button class="btn primary" data-action="add-barber">${ic('plus')} Barbeiro</button></div><div class="rows">${shop.barbers.map(b => `<div class="row"><div class="inline grow" style="flex-wrap:nowrap"><img src="${esc(avatarOf(b))}" alt="" style="width:56px;height:56px;border-radius:14px;object-fit:cover"><div><h4>${esc(b.name)}</h4><p>${esc((b.specialties || []).join(' · '))} · <span class="mono">${esc(b.schedule?.start)}–${esc(b.schedule?.end)}</span></p></div></div><div class="inline"><span class="badge ${b.active ? 'green' : 'red'}">${b.active ? 'Ativo' : 'Inativo'}</span><button class="btn sm light" data-action="edit-barber" data-id="${b.id}">${ic('edit')} Editar</button><button class="btn sm danger" data-action="delete-barber" data-id="${b.id}">${ic('trash')}</button></div></div>`).join('') || '<p class="muted">Cadastre o primeiro profissional.</p>'}</div></div>`;
const ownerServices = shop => `<div class="panel"><div class="section-title"><div><h2>Serviços e preços</h2><p>Duração, valor e estilos relacionados.</p></div><button class="btn primary" data-action="add-service">${ic('plus')} Serviço</button></div><div class="rows">${shop.services.map(s => `<div class="row"><div class="grow"><h4>${esc(s.name)}</h4><p>${esc(s.description)} · ${s.duration} min</p><div class="tags" style="margin-top:8px">${tags(s.styles)}</div></div><div class="price-wrap"><span class="price">${money(s.price)}</span><button class="btn sm light" data-action="edit-service" data-id="${s.id}">${ic('edit')}</button><button class="btn sm danger" data-action="delete-service" data-id="${s.id}">${ic('trash')}</button></div></div>`).join('') || '<p class="muted">Cadastre seus serviços.</p>'}</div></div>`;
const ownerPortfolio = shop => `<div class="panel"><div class="section-title"><div><h2>Fotos dos trabalhos</h2><p>Ajude o cliente a escolher pelo resultado.</p></div><button class="btn primary" data-action="add-portfolio">${ic('plus')} Foto</button></div>${shop.portfolio.length ? `<div class="portfolio-grid">${shop.portfolio.map(p => `<div class="portfolio-item"><img src="${esc(img(p.imageUrl))}" alt="${esc(p.title)}"><span>${esc(p.title)}<button data-action="delete-portfolio" data-id="${p.id}" aria-label="Remover foto">${ic('x')}</button></span></div>`).join('')}</div>` : empty('camera', 'Portfólio vazio', 'Adicione fotos reais dos trabalhos da equipe.')}</div>`;
const ownerReviews = shop => `<div class="panel"><div class="section-title"><div><h2>Avaliações recebidas</h2><p>Feedback da barbearia e de cada profissional.</p></div></div>${ratingSummary(shop)}${shop.reviews?.length ? reviewList(shop.reviews) : empty('star', 'Sem avaliações ainda', 'As avaliações de atendimentos concluídos aparecem aqui.')}</div>`;
const ownerShopForm = shop => `<div class="panel"><div class="section-title"><div><h2>Perfil do estabelecimento</h2><p>Estas informações aparecem para os clientes.</p></div></div><form id="ownerShopForm"><div class="form-grid"><div class="field span-2"><label for="osName">Nome</label><input id="osName" name="name" value="${esc(shop.name)}"></div><div class="field span-2"><label for="osDesc">Descrição</label><textarea id="osDesc" name="description">${esc(shop.description)}</textarea></div><div class="field span-2"><label for="osAddr">Endereço</label><input id="osAddr" name="address" value="${esc(shop.address)}"></div><div class="field"><label for="osCity">Cidade</label><input id="osCity" name="city" value="${esc(shop.city)}"></div><div class="field"><label for="osUf">UF</label><input id="osUf" name="state" value="${esc(shop.state)}" maxlength="2"></div><div class="field"><label for="osZip">CEP</label><input id="osZip" name="zip" value="${esc(shop.zip)}"></div><div class="field"><label for="osPhone">Telefone</label><input id="osPhone" name="phone" value="${esc(shop.phone)}"></div><div class="field"><label for="osLat">Latitude</label><input id="osLat" name="lat" type="number" step="any" value="${esc(shop.lat)}"></div><div class="field"><label for="osLng">Longitude</label><input id="osLng" name="lng" type="number" step="any" value="${esc(shop.lng)}"></div><div class="field span-2"><label for="osAmb">Estilos de ambiente</label><input id="osAmb" name="ambienceStyles" value="${esc((shop.ambienceStyles || []).join(', '))}"></div></div><div class="form-actions"><button class="btn dark">Salvar perfil</button></div></form><div class="divider"></div><form id="shopPhotoForm"><div class="field"><label for="osPhoto">Foto de capa</label><input id="osPhoto" type="file" name="image" accept="image/*" required><span class="hint">A imagem é reduzida e fica salva neste navegador.</span></div><div class="form-actions"><button class="btn light">Enviar nova capa</button></div></form></div>`;
const bars = (items, key = 'name') => { const max = Math.max(1, ...(items || []).map(x => x.count)); return (items || []).map(x => `<div class="bar-line"><span>${esc(x[key])}</span><strong>${x.count}</strong><div class="track"><div class="fill" style="width:${Math.round(x.count / max * 100)}%"></div></div></div>`).join('') || '<p class="muted">Sem dados concluídos.</p>'; };
function ownerReports(r) {
  if (!r) return empty('chart', 'Sem relatório', 'Conclua atendimentos para gerar indicadores.');
  return `<div class="stat-grid"><div class="stat"><small>Agendamentos</small><strong>${r.totalAppointments}</strong></div><div class="stat"><small>Concluídos</small><strong>${r.completedAppointments}</strong></div><div class="stat"><small>Faturamento</small><strong>${money(r.revenue)}</strong></div><div class="stat"><small>Novos clientes no mês</small><strong>${r.newClients}</strong></div></div>
  <div class="report-grid" style="margin-top:16px"><div class="report-card"><h4>Serviços mais procurados</h4><div class="bar-list">${bars(r.topServices)}</div></div><div class="report-card"><h4>Horários de pico</h4><div class="bar-list">${bars(r.busyHours, 'hour')}</div></div><div class="report-card"><h4>Barbeiros mais procurados</h4><div class="bar-list">${bars(r.topBarbers)}</div></div></div>`;
}
const PLAN_FEATURES = { freemium: ['Perfil padronizado', 'Serviços e profissionais', 'Recebimento de agendamentos'], basic: ['Tudo do Freemium', 'Gestão completa da agenda', 'Portfólio e avaliações'], professional: ['Tudo do Básico', 'Relatórios do estabelecimento', 'Recursos avançados de divulgação'] };
const planCards = (cur, action) => `<div class="plan-grid">${state.meta.plans.map(p => `<div class="plan-card ${p.id === 'professional' ? 'featured' : ''}">${p.id === 'professional' ? '<span class="badge gold" style="width:fit-content">Mais completo</span>' : ''}<h3>${esc(p.name)}</h3><div class="plan-price">${p.price ? money(p.price) : 'Grátis'}${p.price ? '<small>/mês</small>' : ''}</div><p class="muted">${esc(p.description)}</p><ul>${PLAN_FEATURES[p.id].map(f => `<li>${ic('check')}<span>${f}</span></li>`).join('')}</ul>${action(p)}</div>`).join('')}</div>`;
const ownerPlan = shop => `<div class="panel"><div class="section-title"><div><h2>Plano</h2><p>Os valores seguem o escopo do projeto. Não há cobrança real.</p></div></div>${planCards(shop.plan, p => `<button class="btn ${shop.plan === p.id ? 'success' : 'dark'} block" data-action="select-plan" data-plan="${p.id}">${shop.plan === p.id ? `${ic('check')} Plano atual` : 'Selecionar'}</button>`)}<div class="note" style="margin-top:18px"><strong>Outros modelos previstos:</strong> divulgação paga em posições de destaque e comissão por agendamento (exemplo de 5%). Neste MVP o destaque é definido pelo administrador e não há gateway de pagamento.</div></div>`;

async function barberModal(existing = null) {
  const days = existing?.schedule?.days || [1, 2, 3, 4, 5, 6];
  openModal(modalShell(existing ? 'Editar barbeiro' : 'Novo barbeiro', `<form id="barberForm"><div class="form-grid"><div class="field span-2"><label for="bfName">Nome</label><input id="bfName" name="name" value="${esc(existing?.name || '')}" required></div><div class="field span-2"><label for="bfBio">Bio</label><textarea id="bfBio" name="bio">${esc(existing?.bio || '')}</textarea></div><div class="field span-2"><label for="bfSpec">Especialidades</label><input id="bfSpec" name="specialties" value="${esc((existing?.specialties || []).join(', '))}" placeholder="Degradê, Freestyle, Barba"></div><div class="field"><label for="bfStart">Início</label><input id="bfStart" type="time" name="start" value="${esc(existing?.schedule?.start || '09:00')}" required></div><div class="field"><label for="bfEnd">Fim</label><input id="bfEnd" type="time" name="end" value="${esc(existing?.schedule?.end || '19:00')}" required></div><div class="field span-2"><label>Dias de trabalho</label><div class="checkbox-grid">${WD.map((n, i) => `<label class="check-pill"><input type="checkbox" name="days" value="${i}" ${days.includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div></div><div class="form-actions"><button type="button" class="btn light" data-action="close-modal">Cancelar</button><button class="btn primary">Salvar</button></div></form>`));
  $('barberForm').addEventListener('submit', async e => { e.preventDefault(); const fd = new FormData(e.currentTarget), body = Object.fromEntries([...fd.entries()].filter(([k]) => k !== 'days')); body.days = fd.getAll('days').map(Number); try { await api(existing ? `/api/owner/barbers/${existing.id}` : '/api/owner/barbers', { method: existing ? 'PUT' : 'POST', body }); closeModal(); toast('Barbeiro salvo.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } });
}
function serviceModal(existing = null) {
  openModal(modalShell(existing ? 'Editar serviço' : 'Novo serviço', `<form id="serviceForm"><div class="form-grid"><div class="field span-2"><label for="svName">Nome</label><input id="svName" name="name" value="${esc(existing?.name || '')}" required></div><div class="field span-2"><label for="svDesc">Descrição</label><textarea id="svDesc" name="description">${esc(existing?.description || '')}</textarea></div><div class="field"><label for="svPrice">Preço (R$)</label><input id="svPrice" name="price" type="number" min="0" step="0.01" value="${esc(existing?.price ?? '')}" required></div><div class="field"><label for="svDur">Duração (min)</label><input id="svDur" name="duration" type="number" min="15" step="5" value="${esc(existing?.duration ?? 30)}" required></div><div class="field span-2"><label for="svStyles">Estilos relacionados</label><input id="svStyles" name="styles" value="${esc((existing?.styles || []).join(', '))}" placeholder="Degradê, Social, Barba"></div></div><div class="form-actions"><button type="button" class="btn light" data-action="close-modal">Cancelar</button><button class="btn primary">Salvar</button></div></form>`));
  $('serviceForm').addEventListener('submit', async e => { e.preventDefault(); try { await api(existing ? `/api/owner/services/${existing.id}` : '/api/owner/services', { method: existing ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(e.currentTarget).entries()) }); closeModal(); toast('Serviço salvo.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } });
}
function portfolioModal(shop) {
  openModal(modalShell('Adicionar trabalho', `<form id="portfolioForm"><div class="form-grid"><div class="field span-2"><label for="pfBarber">Barbeiro</label><select id="pfBarber" name="barberId" required><option value="">Selecione</option>${shop.barbers.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div><div class="field span-2"><label for="pfTitle">Título</label><input id="pfTitle" name="title" placeholder="Ex.: Degradê baixo"></div><div class="field span-2"><label for="pfStyles">Estilos</label><input id="pfStyles" name="styles" placeholder="Degradê, Freestyle"></div><div class="field span-2"><label for="pfImg">Imagem</label><input id="pfImg" type="file" name="image" accept="image/*" required><span class="hint">A imagem é reduzida e fica salva neste navegador.</span></div></div><div class="form-actions"><button type="button" class="btn light" data-action="close-modal">Cancelar</button><button class="btn primary">Enviar foto</button></div></form>`));
  $('portfolioForm').addEventListener('submit', async e => { e.preventDefault(); try { await api('/api/owner/portfolio', { method: 'POST', body: new FormData(e.currentTarget) }); closeModal(); toast('Foto adicionada ao portfólio.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } });
}

/* ---------- admin ---------- */
async function renderAdmin() {
  if (!state.me || state.me.role !== 'admin') { appEl.innerHTML = `<section class="page narrow">${empty('shield', 'Área administrativa', 'Apenas administradores do sistema acessam esta tela.', '<button class="btn dark" data-action="auth">Entrar</button>')}</section>`; return; }
  const [ov, users, shops, appts, reviews] = await Promise.all([api('/api/admin/overview'), api('/api/admin/users'), api('/api/admin/shops'), api('/api/admin/appointments'), api('/api/admin/reviews')]);
  const T = state.adminTab, t = (h, id) => `<div class="panel"><div class="section-title"><div><h2>${h[0]}</h2><p>${h[1]}</p></div></div>${id}</div>`;
  const content = T === 'users' ? t(['Usuários', 'Gerenciamento de contas do sistema.'], `<div class="table-wrap"><table class="admin-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Tipo</th><th>Status</th><th></th></tr></thead><tbody>${users.users.map(u => `<tr><td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td><td>${roleLabel(u.role)}</td><td><span class="badge ${u.active !== false ? 'green' : 'red'}">${u.active !== false ? 'Ativo' : 'Suspenso'}</span></td><td>${u.id === state.me.id ? '<span class="muted">Conta atual</span>' : `<button class="btn sm ${u.active !== false ? 'danger' : 'success'}" data-action="admin-user" data-id="${u.id}" data-active="${u.active === false}">${u.active !== false ? 'Suspender' : 'Ativar'}</button>`}</td></tr>`).join('')}</tbody></table></div>`)
    : T === 'appointments' ? t(['Agendamentos', 'Visão global e correção de status.'], `<div class="table-wrap"><table class="admin-table"><thead><tr><th>Data</th><th>Cliente</th><th>Barbearia</th><th>Serviço</th><th>Status</th></tr></thead><tbody>${appts.appointments.map(a => `<tr><td class="mono">${dateTime(a.start)}</td><td>${esc(a.client?.name || 'Cliente')}</td><td>${esc(a.shop?.name || '-')}</td><td>${esc(a.service?.name || '-')}<br><span class="muted sm">${esc(a.barber?.name || '-')}</span></td><td>${statusSelect('admin-appt-status', a)}</td></tr>`).join('')}</tbody></table></div>`)
    : T === 'reviews' ? t(['Avaliações', 'Moderação das avaliações publicadas.'], reviews.reviews.length ? reviews.reviews.map(r => `<div class="review"><div class="av">${esc(initials(r.userName))}</div><div><div class="review-head"><div><strong>${esc(r.userName)}</strong> <span class="muted">em ${esc(r.shopName)}</span></div>${starRow(r.rating)}</div><div class="muted sm">${esc(r.barberName)} · ${shortDate(r.createdAt)}</div><p>${esc(r.comment || 'Sem comentário.')}</p><button class="btn sm danger" style="margin-top:10px" data-action="admin-delete-review" data-id="${r.id}">${ic('trash')} Remover</button></div></div>`).join('') : empty('star', 'Sem avaliações', 'Não há avaliações para moderar.'))
    : t(['Barbearias', 'Disponibilidade e posições de destaque.'], `<div class="table-wrap"><table class="admin-table"><thead><tr><th>Estabelecimento</th><th>Plano</th><th>Nota</th><th>Status</th><th>Destaque</th><th>Ações</th></tr></thead><tbody>${shops.shops.map(s => `<tr><td><strong>${esc(s.name)}</strong><br><span class="muted sm">${esc(s.city)} - ${esc(s.state)}</span></td><td>${esc(s.plan)}</td><td>${starRow(s.rating)}</td><td><span class="badge ${s.active !== false ? 'green' : 'red'}">${s.active !== false ? 'Ativa' : 'Suspensa'}</span></td><td>${s.featured ? `<span class="badge gold">Sim</span>` : 'Não'}</td><td><div class="inline"><button class="btn sm ${s.active !== false ? 'danger' : 'success'}" data-action="admin-shop-active" data-id="${s.id}" data-active="${s.active === false}">${s.active !== false ? 'Suspender' : 'Ativar'}</button><button class="btn sm light" data-action="admin-shop-feature" data-id="${s.id}" data-featured="${!s.featured}">${s.featured ? 'Tirar destaque' : 'Destacar'}</button></div></td></tr>`).join('')}</tbody></table></div>`);
  appEl.innerHTML = `<section class="page"><div class="page-head"><div><span class="eyebrow">Sistema</span><h1>Administração</h1><p>Usuários, barbearias, agendamentos e avaliações.</p></div></div>
    <div class="stat-grid"><div class="stat"><small>Usuários</small><strong>${ov.overview.users}</strong></div><div class="stat"><small>Barbearias ativas</small><strong>${ov.overview.activeShops}</strong></div><div class="stat"><small>Agendamentos</small><strong>${ov.overview.appointments}</strong></div><div class="stat"><small>Avaliações</small><strong>${ov.overview.reviews}</strong></div></div>
    <div class="tabbar">${[['shops', 'Barbearias'], ['users', 'Usuários'], ['appointments', 'Agendamentos'], ['reviews', 'Avaliações']].map(([id, l]) => `<button class="tab ${T === id ? 'active' : ''}" data-action="admin-tab" data-tab="${id}">${l}</button>`).join('')}</div>${content}</section>`;
}

/* ---------- planos ---------- */
async function renderPlans() {
  appEl.innerHTML = `<section class="page"><div class="page-head"><div><span class="eyebrow">Para barbearias</span><h1>Planos</h1><p>Cadastro gratuito, assinatura e divulgação em destaque.</p></div>${state.me?.role === 'owner' ? '<button class="btn dark" data-go="owner">Gerenciar meu plano</button>' : '<button class="btn dark" data-action="auth" data-tab="register">Cadastrar estabelecimento</button>'}</div>
    ${planCards(null, p => `<button class="btn ${p.id === 'professional' ? 'dark' : 'light'} block" data-action="${state.me?.role === 'owner' ? 'goto-owner' : 'auth'}" data-tab="register">${p.price ? 'Começar com ' + esc(p.name) : 'Começar grátis'}</button>`)}
    <div class="panel"><div class="section-title"><div><h2>Outros modelos previstos</h2></div></div><div class="form-grid"><div class="note"><strong>Divulgação.</strong> A barbearia paga para aparecer em posições de destaque.</div><div class="note"><strong>Comissão (a decidir).</strong> Exemplo do escopo: 5% por agendamento. O MVP não executa cobrança.</div></div></div></section>`;
}

/* ---------- autenticação ---------- */
function showAuth(tab = 'login', after = null) {
  const draw = mode => {
    openModal(modalShell(mode === 'login' ? 'Entrar' : 'Criar conta', `<div class="auth-tabs" role="tablist"><button class="auth-tab ${mode === 'login' ? 'active' : ''}" data-auth-tab="login">Entrar</button><button class="auth-tab ${mode === 'register' ? 'active' : ''}" data-auth-tab="register">Criar conta</button></div>${mode === 'login'
      ? `<form id="authForm"><div class="form-grid"><div class="field span-2"><label for="auMail">E-mail</label><input id="auMail" name="email" type="email" required autocomplete="email"></div><div class="field span-2"><label for="auPw">Senha</label><input id="auPw" name="password" type="password" required autocomplete="current-password"></div></div><div class="form-actions"><button class="btn primary block">Entrar</button></div></form>
        <div class="demo-box"><span class="eyebrow">Contas de demonstração</span><div class="row-btns"><button class="btn sm light" data-action="demo" data-email="cliente@deuregua.app">Cliente</button><button class="btn sm light" data-action="demo" data-email="barbearia@deuregua.app">Barbearia</button><button class="btn sm light" data-action="demo" data-email="admin@deuregua.app">Admin</button></div></div>`
      : `<form id="authForm"><div class="form-grid"><div class="field span-2"><label for="auRole">Quero usar como</label><select id="auRole" name="role"><option value="customer">Cliente: procurar e agendar</option><option value="owner">Barbearia: divulgar e gerenciar agenda</option></select></div><div class="field span-2"><label for="auName">Nome</label><input id="auName" name="name" required></div><div class="field"><label for="auMail">E-mail</label><input id="auMail" name="email" type="email" required></div><div class="field"><label for="auPhone">Telefone</label><input id="auPhone" name="phone"></div><div class="field span-2"><label for="auPw">Senha</label><input id="auPw" name="password" type="password" minlength="6" required autocomplete="new-password"><span class="hint">Mínimo de 6 caracteres.</span></div></div><div class="form-actions"><button class="btn primary block">Criar conta</button></div></form>`}`));
    document.querySelectorAll('[data-auth-tab]').forEach(b => b.addEventListener('click', () => draw(b.dataset.authTab)));
    $('authForm').addEventListener('submit', async e => { e.preventDefault(); await doAuth(mode === 'login' ? '/api/auth/login' : '/api/auth/register', Object.fromEntries(new FormData(e.currentTarget).entries()), mode, after); });
  };
  draw(tab);
}
async function doAuth(url, body, mode, after) {
  try {
    const d = await api(url, { method: 'POST', body }); state.me = d.user; closeModal();
    if (state.me.role === 'customer' && state.me.profile?.lat != null) await setLocation(state.me.profile.lat, state.me.profile.lng, state.me.profile.locationName || 'Minha localização');
    toast(mode === 'login' ? `Bem-vindo de volta, ${state.me.name.split(' ')[0]}!` : 'Conta criada com sucesso!');
    if (after) { updateNav(); after(); } else if (state.me.role === 'owner') go('owner'); else if (state.me.role === 'admin') go('admin'); else renderRoute();
  } catch (err) { toast(err.message, 'error'); }
}

/* ---------- eventos ---------- */
document.addEventListener('click', async e => {
  if (e.target === modalRoot) { closeModal(); return; }
  const g = e.target.closest('[data-go]');
  if (g && !e.target.closest('[data-action]')) { e.preventDefault(); const [n, id] = g.dataset.go.split(':'); closeModal(); go(n, id || null); return; }
  const tabBtn = e.target.closest('[data-auth-tab]'); if (tabBtn) return;
  const fs = e.target.closest('[data-filter-set]');
  if (fs) { const k = fs.dataset.filterSet, v = fs.dataset.value; if (k === 'distance' && v && !state.loc) { locationModal(); return; } state.filters[k] = state.filters[k] === v && v !== '' ? '' : v; drawFilters(); drawResults(); return; }
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action, d = el.dataset;
  try {
    switch (a) {
      case 'close-modal': closeModal(); break;
      case 'back': if (history.length > 1) history.back(); else go('discover'); break;
      case 'theme': { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; document.documentElement.dataset.theme = dark ? 'light' : 'dark'; lsSet('deu_regua_theme', dark ? 'light' : 'dark'); updateNav(); break; }
      case 'auth': showAuth(d.tab || 'login'); break;
      case 'demo': await doAuth('/api/auth/login', { email: d.email, password: 'demo123' }, 'login', null); break;
      case 'logout': await api('/api/auth/logout', { method: 'POST' }); state.me = null; toast('Sessão encerrada.'); go('discover'); break;
      case 'goto-owner': go('owner'); break;
      case 'location': locationModal(); break;
      case 'gps': gps(); break;
      case 'set-place': await setLocation(Number(d.lat), Number(d.lng), 'Belo Horizonte · ' + d.name); closeModal(); toast(`Localização: ${d.name}.`); if (route.name === 'discover') renderDiscover(); else if (route.name === 'profile') renderProfile(); break;
      case 'clear-loc': await setLocation(null, null, ''); closeModal(); if (route.name === 'discover') renderDiscover(); break;
      case 'clear-filters': state.filters = { ...state.filters, q: '', distance: '', price: '', service: '', rating: '', ambience: '', sort: 'match' }; if ($('searchQ')) $('searchQ').value = ''; drawFilters(); drawResults(); break;
      case 'toggle-compare': {
        const id = d.id; if (state.compare.has(id)) state.compare.delete(id); else { if (state.compare.size >= 3) { toast('Você pode comparar no máximo 3 barbearias.', 'error'); break; } state.compare.add(id); }
        saveCompare(); toast(state.compare.has(id) ? 'Adicionada à comparação.' : 'Removida da comparação.');
        if (route.name === 'compare') renderCompare(); else if (route.name === 'discover') { drawResults(); } else renderRoute(); break;
      }
      case 'favorite-shop': case 'favorite-barber': {
        if (!state.me) { showAuth(); break; }
        if (state.me.role !== 'customer') { toast('Favoritos são recursos da conta de cliente.', 'error'); break; }
        const r = await api('/api/favorites/toggle', { method: 'POST', body: { type: a === 'favorite-shop' ? 'shop' : 'barber', id: d.id } }); state.me = r.user; toast(r.active ? 'Adicionado aos favoritos.' : 'Removido dos favoritos.');
        if (route.name === 'discover') drawResults(); else renderRoute(); break;
      }
      case 'book': bookingModal(d.shop, d.barber || '', d.service || ''); break;
      case 'bk-barber': bk.barberId = d.id; bkPickDate(); bkLoad(); break;
      case 'bk-service': bk.serviceId = d.id; bkLoad(); break;
      case 'bk-date': bk.date = d.date; bk.auto = false; bkLoad(); break;
      case 'select-slot': bk.time = d.time; drawBooking(); break;
      case 'bk-confirm': { if (!bk?.time) break; const b = { shopId: bk.shop.id, barberId: bk.barberId, serviceId: bk.serviceId, date: bk.date, time: bk.time }; try { await api('/api/appointments', { method: 'POST', body: b }); closeModal(); toast('Agendamento criado. A barbearia vai confirmar.'); go('appointments'); } catch (err) { toast(err.message, 'error'); bkLoad(); } break; }
      case 'cancel-appointment': if (el.dataset.sure === '1') { await api(`/api/appointments/${d.id}/cancel`, { method: 'PATCH' }); toast('Agendamento cancelado.'); renderAppointments(); } else { el.dataset.sure = '1'; el.textContent = 'Confirmar cancelamento'; setTimeout(() => { if (el.isConnected) { el.dataset.sure = ''; el.textContent = 'Cancelar'; } }, 4000); } break;
      case 'review': reviewModal(d.id, d.shop, d.barber); break;
      case 'rate': { $('ratingVal').value = d.n; modalRoot.querySelectorAll('.stars-input button').forEach((b, i) => b.classList.toggle('on', i < Number(d.n))); break; }
      case 'owner-tab': state.ownerTab = d.tab; renderOwner(); break;
      case 'add-barber': barberModal(); break;
      case 'edit-barber': { const { shop } = await api('/api/owner/shop'); barberModal(shop.barbers.find(b => b.id === d.id)); break; }
      case 'add-service': serviceModal(); break;
      case 'edit-service': { const { shop } = await api('/api/owner/shop'); serviceModal(shop.services.find(s => s.id === d.id)); break; }
      case 'add-portfolio': { const { shop } = await api('/api/owner/shop'); portfolioModal(shop); break; }
      case 'delete-barber': case 'delete-service': case 'delete-portfolio': case 'admin-delete-review': {
        if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.innerHTML = 'Confirmar?'; setTimeout(() => { if (el.isConnected) renderRoute(); }, 3500); break; }
        const path = { 'delete-barber': `/api/owner/barbers/${d.id}`, 'delete-service': `/api/owner/services/${d.id}`, 'delete-portfolio': `/api/owner/portfolio/${d.id}`, 'admin-delete-review': `/api/admin/reviews/${d.id}` }[a];
        await api(path, { method: 'DELETE' }); toast('Removido.'); route.name === 'admin' ? renderAdmin() : renderOwner(); break;
      }
      case 'select-plan': await api('/api/owner/plan', { method: 'PUT', body: { plan: d.plan } }); toast('Plano selecionado.'); renderOwner(); break;
      case 'admin-tab': state.adminTab = d.tab; renderAdmin(); break;
      case 'admin-user': await api(`/api/admin/users/${d.id}`, { method: 'PATCH', body: { active: d.active === 'true' } }); toast('Usuário atualizado.'); renderAdmin(); break;
      case 'admin-shop-active': await api(`/api/admin/shops/${d.id}`, { method: 'PATCH', body: { active: d.active === 'true' } }); toast('Barbearia atualizada.'); renderAdmin(); break;
      case 'admin-shop-feature': await api(`/api/admin/shops/${d.id}`, { method: 'PATCH', body: { featured: d.featured === 'true' } }); toast('Destaque atualizado.'); renderAdmin(); break;
      case 'reset-demo': if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Clique de novo para apagar tudo'; setTimeout(() => { el.dataset.sure = ''; el.textContent = 'Restaurar dados de exemplo'; }, 4000); break; } await Backend.reset(); state.me = null; state.compare = new Set(); saveCompare(); toast('Dados de exemplo restaurados.'); go('discover'); break;
    }
  } catch (err) { toast(err.message, 'error'); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.matches('[data-filter]')) { state.filters[t.dataset.filter] = t.value; drawFilters(); drawResults(); }
  else if (t.matches('.owner-status')) { try { await api(`/api/owner/appointments/${t.dataset.id}/status`, { method: 'PATCH', body: { status: t.value } }); toast('Status atualizado.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } }
  else if (t.matches('.admin-appt-status')) { try { await api(`/api/admin/appointments/${t.dataset.id}/status`, { method: 'PATCH', body: { status: t.value } }); toast('Status atualizado.'); renderAdmin(); } catch (err) { toast(err.message, 'error'); } }
  else if (t.id === 'presetLoc' && t.value) { const [la, ln] = t.value.split(','); $('scLat').value = la; $('scLng').value = ln; }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'ownerShopForm') { e.preventDefault(); try { await api('/api/owner/shop', { method: 'PUT', body: Object.fromEntries(new FormData(f).entries()) }); toast('Perfil atualizado.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } }
  if (f.id === 'shopPhotoForm') { e.preventDefault(); try { await api('/api/owner/shop-photo', { method: 'POST', body: new FormData(f) }); toast('Foto de capa atualizada.'); renderOwner(); } catch (err) { toast(err.message, 'error'); } }
});
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && !t.dataset.fb) { t.dataset.fb = '1'; t.src = Art.get('art:shop-7'); } }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalRoot.firstChild) closeModal(); });
$('mobileMenu').addEventListener('click', () => navEl.classList.toggle('open'));

/* ---------- início ---------- */
(async function init() {
  const th = lsGet('deu_regua_theme'); if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th;
  try {
    await Backend.init();
    const [me, meta] = await Promise.all([api('/api/auth/me'), api('/api/meta')]); state.me = me.user; state.meta = meta;
    const saved = (() => { try { return JSON.parse(lsGet('deu_regua_loc') || 'null'); } catch (_) { return null; } })();
    const p = state.me?.role === 'customer' ? state.me.profile : null;
    if (p?.lat != null) state.loc = { lat: p.lat, lng: p.lng, name: p.locationName || 'Minha localização' }; else if (saved?.lat != null) state.loc = saved;
    if (state.loc) { state.filters.lat = state.loc.lat; state.filters.lng = state.loc.lng; }
  } catch (e) { console.error(e); }
  route = routeFromHash(); try { history.replaceState({ name: route.name, id: null }, ''); } catch (_) {}
  await renderRoute();
})();
