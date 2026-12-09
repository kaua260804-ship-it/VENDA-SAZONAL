// Carrega e lê o Excel (SheetJS via CDN, global XLSX) e devolve dados "crus" normalizados.

export const FILE_URL = './dados/venda sazonal.xlsx';
export const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const ABBR = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];

export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

export function toNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v ?? '').replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

export const cod = v => String(v ?? '').trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
const codes = v => String(v ?? '').split(/[;,\n]+/).map(cod).filter(Boolean);

export function monthName(v) {
  if (v instanceof Date) return MONTHS[new Date(v.getTime() + 12 * 3600e3).getUTCMonth()];
  if (typeof v === 'number') {
    if (v >= 1 && v <= 12) return MONTHS[v - 1];
    return MONTHS[new Date(Math.round((v - 25569) * 86400e3) + 12 * 3600e3).getUTCMonth()];
  }
  const parts = norm(v).toLowerCase().split(/[\/\-\s.]+/).filter(Boolean);
  for (const p of parts) {
    const i = ABBR.indexOf(p.slice(0, 3));
    if (isNaN(p) && i >= 0) return MONTHS[i];
  }
  if (parts.length >= 2 && +parts[1] >= 1 && +parts[1] <= 12) return MONTHS[+parts[1] - 1];
  return '';
}

function pick(headers, cands) {
  const nh = headers.map(h => [h, norm(h)]);
  for (const c of cands) { const f = nh.find(([, n]) => n === c); if (f) return f[0]; }
  for (const c of cands) { const f = nh.find(([, n]) => n.includes(c)); if (f) return f[0]; }
  return null;
}

function readSheet(wb, name, must) {
  const key = wb.SheetNames.find(n => norm(n) === name);
  if (!key) throw new Error(`Aba "${name}" não encontrada no arquivo.`);
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[key], { header: 1, defval: '', raw: true });
  let i = aoa.slice(0, 15).findIndex(r => r.some(c => norm(c).includes(must)));
  if (i < 0) i = 0;
  const headers = (aoa[i] || []).map(h => String(h).trim());
  const rows = aoa.slice(i + 1).map(r => {
    const o = {};
    headers.forEach((h, j) => { if (h) o[h] = r[j]; });
    return o;
  });
  return { headers, rows };
}

function need(col, label, sheet) {
  if (!col) throw new Error(`Coluna "${label}" não encontrada na aba ${sheet}.`);
  return col;
}

export async function loadData() {
  const res = await fetch(encodeURI(FILE_URL));
  if (!res.ok) throw new Error(`Não foi possível abrir "${FILE_URL}" (HTTP ${res.status}).`);
  const wb = XLSX.read(await res.arrayBuffer(), { type: 'array', cellDates: true });

  const a = readSheet(wb, 'VD25', 'CODIGO');
  const a_code = need(pick(a.headers, ['CODIGO']), 'CÓDIGO', 'VD25');
  const a_qty = need(pick(a.headers, ['QTD']), 'QTD', 'VD25');
  const a_val = need(pick(a.headers, ['TOTAL R$', 'TOTAL']), 'TOTAL R$', 'VD25');
  const a_mon = need(pick(a.headers, ['MES']), 'MÊS', 'VD25');
  const a_sto = need(pick(a.headers, ['LOJAS C5']), 'LOJAS C5', 'VD25');
  const vd25 = a.rows.map(r => ({
    code: cod(r[a_code]), qty: toNum(r[a_qty]), val: toNum(r[a_val]),
    month: monthName(r[a_mon]), store: String(r[a_sto] ?? '').trim()
  }));

  const b = readSheet(wb, 'VD26', 'CODIGO PRODUTO');
  const b_code = need(pick(b.headers, ['CODIGO PRODUTO']), 'Código Produto', 'VD26');
  const b_qty = need(pick(b.headers, ['VENDA QUANTIDADE']), 'Venda Quantidade', 'VD26');
  const b_val = need(pick(b.headers, ['VENDA VALOR']), 'Venda Valor', 'VD26');
  const b_mon = need(pick(b.headers, ['DATA']), 'DATA', 'VD26');
  const b_sto = need(pick(b.headers, ['EMPRESA']), 'Empresa', 'VD26');
  const vd26 = b.rows.map(r => ({
    code: cod(r[b_code]), qty: toNum(r[b_qty]), val: toNum(r[b_val]),
    month: monthName(r[b_mon]), store: String(r[b_sto] ?? '').trim()
  }));

  const p = readSheet(wb, 'PRD', 'COD CEST SGE');
  const pc = ['COD CEST SGE', 'COD ACOMP SGE', 'COD CEST C5', 'COD ACOMP C5'].map(c => pick(p.headers, [c]));
  const p_desc = pick(p.headers, ['DESCRICAO', 'PRODUTO', 'NOME', 'ITEM']) || p.headers.find(h => h && !pc.includes(h));
  const p_tipo = pick(p.headers, ['TIPO']);   // <-- NOVO: lê a coluna TIPO da aba PRD
  const prd = p.rows.map(r => ({
    desc: String(r[p_desc] ?? '').trim(),
    tipo: String(r[p_tipo] ?? '').trim(),     // <-- NOVO
    c25: [...codes(r[pc[0]]), ...codes(r[pc[1]])],
    c26: [...codes(r[pc[2]]), ...codes(r[pc[3]])]
  })).filter(x => x.desc && (x.c25.length || x.c26.length));

  const t = readSheet(wb, 'TABLE', 'PRECO 2026');
  const t_price25 = need(pick(t.headers, ['PRECO 2025']), 'PRECO 2025', 'TABLE');
  const t_price26 = need(pick(t.headers, ['PRECO 2026']), 'PRECO 2026', 'TABLE');
  const t_desc = pick(t.headers, ['DESC CESTA C5']) || pick(t.headers, ['DESCRICAO']) || t.headers[3];
  const tc = ['COD CEST SGE', 'COD ACOMP SGE', 'COD CEST C5', 'COD ACOMP C5'].map(c => pick(t.headers, [c])).filter(Boolean);
  
  const table = t.rows.map(r => ({
    desc: String(r[t_desc] ?? '').trim(),
    price25: r[t_price25] === '' ? null : toNum(r[t_price25]),
    price26: r[t_price26] === '' ? null : toNum(r[t_price26]),
    codes: tc.flatMap(c => codes(r[c]))
  })).filter(x => x.desc);

  const e = readSheet(wb, 'ESTQ', 'QUANTIDADE EM ESTOQUE');
  const e_code = need(pick(e.headers, ['CODIGO PRODUTO', 'CODIGO', 'COD']), 'Código', 'ESTQ');
  const e_qty = need(pick(e.headers, ['QUANTIDADE EM ESTOQUE', 'ESTOQUE']), 'Quantidade em Estoque', 'ESTQ');
  const estq = new Map();
  e.rows.forEach(r => {
    const c = cod(r[e_code]);
    if (c) estq.set(c, (estq.get(c) || 0) + toNum(r[e_qty]));
  });

  return { vd25, vd26, prd, table, estq };
}