const nf = new Intl.NumberFormat('pt-BR');
const cf = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const pf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const int = v => nf.format(Math.round(v));
export const brl = v => cf.format(v);
export const pct = v => (v == null ? '—' : (v > 0 ? '+' : '') + pf.format(v) + '%');
const share = v => (v == null ? '—' : pf.format(v) + '%');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sign = v => (v == null ? 'none' : v >= 0 ? 'pos' : 'neg');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Selo de crescimento com seta (não depende só da cor)
const badge = v => `<span class="badge ${sign(v)}">${v == null ? '—' : (v >= 0 ? '▲ ' : '▼ ') + pf.format(Math.abs(v)) + '%'}</span>`;

// Faturamento e quantidade com a mesma fonte (ver table.css)
const money = (v, q) => `<div class="money-cell"><strong>${brl(v)}</strong><span>${int(q)} un.</span></div>`;
const cresHtml = r => badge(r.cres);

export const productCols = [
  { label: 'Descrição', html: r => esc(r.desc) + (r.special ? '<span class="tag">personalizada</span>' : ''), csv: [['Descrição', r => r.desc]] },
  { label: 'Códigos', cls: 'codes',
    html: r => (r.total ? '' : `<span>2025: ${esc(r.c25.join(' + ') || '—')}</span><span>2026: ${esc(r.c26.join(' + ') || '—')}</span>`),
    csv: [['Códigos 2025', r => (r.c25 || []).join('+')], ['Códigos 2026', r => (r.c26 || []).join('+')]] },
  { label: 'Preço Atual', cls: 'num', html: r => (r.price == null ? '—' : brl(r.price)), csv: [['Preço Atual', r => r.price ?? '']] },
  { label: 'Estoque', cls: 'num', html: r => (r.stock == null ? '—' : int(r.stock)), csv: [['Estoque', r => r.stock ?? '']] },
  { label: 'Total 2025', cls: 'num', html: r => money(r.v25, r.q25), csv: [['Qtd 2025', r => r.q25], ['Total 2025 (R$)', r => r.v25]] },
  { label: 'Total 2026', cls: 'num', html: r => money(r.v26, r.q26), csv: [['Qtd 2026', r => r.q26], ['Total 2026 (R$)', r => r.v26]] },
  { label: 'Crescimento', cls: 'num', html: cresHtml, csv: [['CRES%', r => (r.cres == null ? '' : r.cres)]] }
];

export const storeCols = [
  { label: 'Loja / Empresa', html: r => esc(r.store), csv: [['Loja / Empresa', r => r.store]] },
  { label: 'Total 2025', cls: 'num', html: r => money(r.v25, r.q25), csv: [['Qtd 2025', r => r.q25], ['Total 2025 (R$)', r => r.v25]] },
  { label: 'Total 2026', cls: 'num', html: r => money(r.v26, r.q26), csv: [['Qtd 2026', r => r.q26], ['Total 2026 (R$)', r => r.v26]] },
  { label: 'Crescimento', cls: 'num', html: cresHtml, csv: [['CRES%', r => (r.cres == null ? '' : r.cres)]] }
];

export function renderTable(wrap, cols, rows, total) {
  if (!rows.length) { wrap.innerHTML = '<p class="message">Nenhum dado para os filtros selecionados.</p>'; return; }
  const cell = (c, r, tag = 'td') => {
    const content = c.html(r);
    const empty = content === '' ? ' empty' : '';
    return `<${tag} class="${(c.cls || '') + empty}" data-label="${esc(c.label)}">${content}</${tag}>`;
  };
  wrap.innerHTML = `<table>
    <thead><tr>${cols.map(c => `<th class="${c.cls || ''}">${c.label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${cols.map(c => cell(c, r)).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr>${cols.map(c => cell(c, total)).join('')}</tr></tfoot>
  </table>`;
}

export function renderKpi(root, s) {
  const compare = (title, a, b, growth, fmt) => `<div class="kpi-card">
    <h2>${title}</h2>
    <div class="kpi-row now"><span class="yr">2026</span><span class="val">${fmt(b)}</span></div>
    <div class="kpi-row before"><span class="yr">2025</span><span class="val">${fmt(a)}</span></div>
    <div class="kpi-foot"><span>Variação 2026 x 2025</span>${badge(growth)}</div>
  </div>`;

  root.innerHTML = `<h2 class="kpi-section-title">Cestas e kits / personalizadas</h2>
  <div class="kpi-grid">
    ${compare('Quantidade vendida', s.q25, s.q26, s.cq, v => `${int(v)} un.`)}
    ${compare('Faturamento', s.v25, s.v26, s.cv, brl)}
    <div class="kpi-card">
      <h2>Participação das cestas personalizadas</h2>
      <div class="share-line"><span class="lbl">Quantidade 2026</span><b>${share(s.share26.q)}</b></div>
      <div class="share-line"><span class="lbl">Faturamento 2026</span><b>${share(s.share26.v)}</b></div>
      <div class="kpi-foot"><span>2025: Qtd ${share(s.share25.q)} · Fat. ${share(s.share25.v)}</span></div>
    </div>
  </div>`;
}

export function renderFilters(root, opts, filters, onChange) {
  root.innerHTML = '';
  const boxes = [];

  const cats = ['Cestas', 'Kits', 'Personalizadas', 'Outros Produtos'];

  // Busca instantânea por descrição ou código
  const sbox = document.createElement('div');
  sbox.className = 'search';
  sbox.innerHTML = `<span class="search-ico" aria-hidden="true">⌕</span>
    <input type="search" placeholder="Buscar por descrição ou código…" aria-label="Buscar produto por descrição ou código" autocomplete="off">`;
  const sin = sbox.querySelector('input');
  sin.addEventListener('input', () => { filters.search = sin.value; onChange(); });
  root.appendChild(sbox);

  const renderDD = (label, list, set, fmt) => {
    const box = document.createElement('div');
    box.className = 'dd';
    box.innerHTML = `<button type="button" class="dd-btn" aria-haspopup="true" aria-expanded="false"></button>
      <div class="dd-panel" hidden>
        <div class="dd-actions"><button type="button">Limpar seleção</button></div>
        ${list.map(v => `<label><input type="checkbox" value="${esc(v)}"> ${esc(fmt(v))}</label>`).join('')}
      </div>`;
    const btn = box.querySelector('.dd-btn');
    const panel = box.querySelector('.dd-panel');
    const refresh = () => { btn.textContent = `${label}: ${set.size ? set.size + ' selecionado(s)' : 'Todos'} ▾`; };
    btn.addEventListener('click', () => {
      const open = panel.hidden;
      boxes.forEach(b => { b.panel.hidden = true; b.box.classList.remove('open'); b.box.querySelector('.dd-btn').setAttribute('aria-expanded', 'false'); });
      panel.hidden = !open;
      box.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    panel.addEventListener('change', e => {
      if (e.target.checked) set.add(e.target.value); else set.delete(e.target.value);
      refresh(); onChange();
    });
    box.querySelector('.dd-actions button').addEventListener('click', () => {
      set.clear();
      panel.querySelectorAll('input').forEach(i => { i.checked = false; });
      refresh(); onChange();
    });
    boxes.push({ box, panel });
    refresh();
    root.appendChild(box);
  };

  renderDD('Categoria', cats, filters.categories, x => x);
  renderDD('Mês', opts.months, filters.months, cap);
  renderDD('Loja / Empresa', opts.stores, filters.stores, x => x);

  document.addEventListener('click', e => {
    boxes.forEach(b => { if (!b.box.contains(e.target)) { b.panel.hidden = true; b.box.classList.remove('open'); } });
  });
}

export function showError(wrap, err) {
  const hint = location.protocol === 'file:'
    ? ' Abra o site por um servidor (Live Server ou GitHub Pages); o navegador bloqueia a leitura do Excel via file://.'
    : ' Verifique se o arquivo está em dados/venda sazonal.xlsx.';
  wrap.innerHTML = `<p class="message error"><b>Erro ao carregar os dados:</b> ${esc(err.message)}${hint}</p>`;
}
