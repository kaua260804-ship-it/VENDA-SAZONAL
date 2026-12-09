import { norm, MONTHS } from './dataLoader.js';

export const CONFIG = { pers25: '29408', pers26: '14020', price25: 230, price26: 250 };

export const cres = (a, b) => (a ? ((b - a) / a) * 100 : null);

export function prepare(raw) {
  const products = raw.prd.map(p => ({ ...p }));
  
  let pers = products.find(p => norm(p.desc).includes('PERSONALIZADA'));
  if (!pers) { pers = { desc: 'CESTAS PERSONALIZADAS (EMBALAGEM)' }; products.push(pers); }
  Object.assign(pers, { special: true, c25: [CONFIG.pers25], c26: [CONFIG.pers26] });

  const stock = codes => {
    let found = false, s = 0;
    codes.forEach(c => { if (raw.estq.has(c)) { found = true; s += raw.estq.get(c); } });
    return found ? s : null;
  };

  products.forEach(p => {
    // Define o TIPO do produto (vem da coluna TIPO da aba PRD)
    const k = norm(p.desc);
    p.isCesta = p.special || k.includes('CESTA') || k.includes('KIT');
    p.category = p.special ? 'Personalizadas' : (p.tipo || 'Sem tipo');
    
    // Texto usado na busca: descrição + todos os códigos (2025 e 2026)
    p.hay = k + ' ' + [...p.c25, ...p.c26].join(' ');

    // Busca os preços na TABLE (Cruza por descrição exata ou se algum código bater)
    const row = raw.table.find(t => norm(t.desc) === k)
      || (p.special && raw.table.find(t => norm(t.desc).includes('PERSONALIZADA')))
      || raw.table.find(t => t.codes.some(c => p.c26.includes(c) || p.c25.includes(c)));
    
    if (p.special) {
      p.price25 = CONFIG.price25;
      p.price26 = CONFIG.price26;
    } else {
      p.price25 = row ? row.price25 : null;
      p.price26 = row ? row.price26 : null;
    }
    
    p.price = p.price26 || p.price25;
    p.stock = stock(p.c26) ?? stock(p.c25);
  });

  const months = [...new Set([...raw.vd25, ...raw.vd26].map(r => r.month).filter(Boolean))]
    .sort((a, b) => MONTHS.indexOf(a) - MONTHS.indexOf(b));
  const stores = [...new Set([...raw.vd25, ...raw.vd26].map(r => r.store).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  // Lista dinâmica de tipos (vinda da coluna TIPO da aba PRD)
  const types = [...new Set(products.map(p => p.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  return { products, vd25: raw.vd25, vd26: raw.vd26, options: { months, stores, types } };
}

// Busca por descrição ou código; todos os termos digitados precisam aparecer
export const matchSearch = (p, q) => {
  const terms = norm(q || '').split(' ').filter(Boolean);
  return terms.every(t => p.hay.includes(t));
};

const filterRecs = (recs, f) => recs.filter(r =>
  (!f.months.size || f.months.has(r.month)) && 
  (!f.stores.size || f.stores.has(r.store))
);

function index(recs) {
  const m = new Map();
  recs.forEach(r => {
    const o = m.get(r.code) || { q: 0, v: 0 };
    o.q += r.qty; o.v += r.val;
    m.set(r.code, o);
  });
  return m;
}
const sumData = (idx, codes) => codes.reduce((s, c) => {
  const o = idx.get(c);
  return o ? { q: s.q + o.q, v: s.v + o.v } : s;
}, { q: 0, v: 0 });

export function byProduct(d, f) {
  const i25 = index(filterRecs(d.vd25, f));
  const i26 = index(filterRecs(d.vd26, f));
  
  return d.products
    .filter(p => (!f.categories.size || f.categories.has(p.category)) && matchSearch(p, f.search))
    .map(p => {
      const data25 = sumData(i25, p.c25);
      const data26 = sumData(i26, p.c26);
      
      // A REGRA DEFINITIVA:
      // Cestas: Quantidade x Preço da Tabela. Outros: Valor Venda Original.
      const v25 = p.isCesta ? (data25.q * (p.price25 || 0)) : data25.v;
      const v26 = p.isCesta ? (data26.q * (p.price26 || 0)) : data26.v;
      
      return { 
        ...p, 
        q25: data25.q, v25: v25, 
        q26: data26.q, v26: v26, 
        cres: cres(v25, v26),
        cq: cres(data25.q, data26.q) // <-- ADICIONADO: Crescimento de Quantidade por produto
      };
    });
}

export function byStore(d, f) {
  const prods = d.products.filter(p => matchSearch(p, f.search));
  const map25 = new Map(prods.flatMap(p => p.c25.map(c => [c, p])));
  const map26 = new Map(prods.flatMap(p => p.c26.map(c => [c, p])));
  const m = new Map();
  
  const add = (recs, map, y) => filterRecs(recs, f).forEach(r => {
    const p = map.get(r.code);
    if (!p || !r.store) return;
    if (f.categories.size && !f.categories.has(p.category)) return;

    let o = m.get(r.store);
    if (!o) { o = { store: r.store, q25: 0, v25: 0, q26: 0, v26: 0 }; m.set(r.store, o); }
    
    const val = p.isCesta ? (r.qty * (y === 25 ? p.price25 : p.price26)) : r.val;
    
    o['q' + y] += r.qty; 
    o['v' + y] += (val || 0);
  });
  
  add(d.vd25, map25, 25);
  add(d.vd26, map26, 26);
  
  return [...m.values()]
    .map(o => ({ 
      ...o, 
      cres: cres(o.v25, o.v26),   // Crescimento de Faturamento
      cq: cres(o.q25, o.q26)      // Crescimento de Quantidade
    }))
    .sort((a, b) => a.store.localeCompare(b.store, 'pt-BR'));
}

export function totals(rows) {
  const t = k => rows.reduce((s, r) => s + r[k], 0);
  const o = { q25: t('q25'), v25: t('v25'), q26: t('q26'), v26: t('v26') };
  return { 
    ...o, 
    cres: cres(o.v25, o.v26),
    cq: cres(o.q25, o.q26) // Crescimento de Quantidade para a linha TOTAL
  };
}

export function summary(rows) {
  const all = totals(rows);
  const p = totals(rows.filter(r => r.special));
  const share = (a, b) => (b ? (a / b) * 100 : null);
  return {
    ...all,
    cq: cres(all.q25, all.q26), cv: cres(all.v25, all.v26),
    share25: { q: share(p.q25, all.q25), v: share(p.v25, all.v25) },
    share26: { q: share(p.q26, all.q26), v: share(p.v26, all.v26) }
  };
}