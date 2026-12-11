function formatCurrency(value, digits = 2) {
  if (!Number.isFinite(value)) return '—';
  const prefix = value < 0 ? '-$' : '$';
  return prefix + Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function formatPerMile(value) {
  return Number.isFinite(value) ? formatCurrency(value, 3) + '/mi' : '—';
}

function formatPercent(value, digits) {
  if (!Number.isFinite(value)) return '—';
  return (value === 0 ? 0 : value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }) + '%';
}

function roundUpTarget(value, digits) {
  if (!Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  const scaled = value * scale;
  if (!Number.isFinite(scaled)) return value;
  const nearest = Math.round(scaled);
  const quote = nearest / scale;
  return quote >= value ? quote : (nearest + 1) / scale;
}

function setAmount(id, value, digits = 2, showSignColor = false, format = formatCurrency) {
  const element = document.getElementById(id);
  element.textContent = format(value, digits);
  element.classList.toggle('profit-positive', showSignColor && Number.isFinite(value) && value >= 0);
  element.classList.toggle('profit-negative', showSignColor && Number.isFinite(value) && value < 0);
}
