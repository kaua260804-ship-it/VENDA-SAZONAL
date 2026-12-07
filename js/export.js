// Exporta para CSV exatamente o que está visível (linhas filtradas + total).
const cell = v => {
  if (typeof v === 'number') return String(Math.round(v * 100) / 100).replace('.', ',');
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCSV(filename, cols, rows) {
  const flat = cols.flatMap(c => c.csv);
  const lines = [flat.map(([label]) => label), ...rows.map(r => flat.map(([, fn]) => fn(r)))];
  // ";" e BOM para abrir corretamente no Excel pt-BR
  const text = '\ufeff' + lines.map(l => l.map(cell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
