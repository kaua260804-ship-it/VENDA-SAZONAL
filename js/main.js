import { loadData } from './dataLoader.js';
import { prepare, byProduct, byStore, summary, totals } from './logic.js';
import * as ui from './ui.js';
import { downloadCSV } from './export.js';

const $ = id => document.getElementById(id);
const state = { data: null, view: 'products', filters: { search: '', months: new Set(), stores: new Set(), categories: new Set() }, current: null };

const VIEWS = {
  products: { title: 'Painel Gerencial', table: 'Vendas por produto (cesta + acompanhamento)', file: 'painel_gerencial_2025x2026.csv' },
  stores: { title: 'Painel por Loja', table: 'Vendas por loja / empresa', file: 'painel_por_loja_2025x2026.csv' }
};

function render() {
  if (!state.data) return;
  const v = VIEWS[state.view];
  $('title').textContent = v.title;
  $('tableTitle').textContent = v.table;

  if (state.view === 'products') {
    const rows = byProduct(state.data, state.filters);
    $('status').textContent = `${rows.length} de ${state.data.products.length} produtos`;
    
    // Aqui está o segredo: garantir que a linha TOTAL receba o 'cq' calculado pelo totals()
    const tRow = totals(rows);
    const total = { ...tRow, desc: 'TOTAL', total: true, c25: [], c26: [], price: null, stock: null };
    
    $('kpi').hidden = false;
    ui.renderKpi($('kpi'), summary(rows));
    ui.renderTable($('tableWrap'), ui.productCols, rows, total);
    state.current = { cols: ui.productCols, rows: [...rows, total] };
  } else {
    const rows = byStore(state.data, state.filters);
    $('status').textContent = `${rows.length} lojas`;
    
    const tRow = totals(rows);
    const total = { ...tRow, store: 'TOTAL' };
    
    $('kpi').hidden = true; 
    ui.renderTable($('tableWrap'), ui.storeCols, rows, total);
    state.current = { cols: ui.storeCols, rows: [...rows, total] };
  }
}

document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => {
  state.view = btn.dataset.view;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b === btn));
  render();
}));

$('menuBtn').addEventListener('click', () => document.body.classList.toggle('collapsed'));
$('exportBtn').addEventListener('click', () => {
  if (state.current) downloadCSV(VIEWS[state.view].file, state.current.cols, state.current.rows);
});
if (window.innerWidth < 800) document.body.classList.add('collapsed');

(async function init() {
  try {
    state.data = prepare(await loadData());
    ui.renderFilters($('filters'), state.data.options, state.filters, render);
    $('status').textContent = `${state.data.products.length} produtos carregados`;
    render();
  } catch (err) {
    console.error(err);
    $('status').textContent = 'Falha ao carregar';
    $('kpi').hidden = true;
    ui.showError($('tableWrap'), err);
  }
})();