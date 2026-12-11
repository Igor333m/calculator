const SHARED_TRUCK_INPUTS = {
  fuel_price: { label: 'Fuel price ($/gallon)', value: '5.64', step: '0.01', required: true },
  mpg: { label: 'Truck MPG', value: '6.5', step: '0.1', min: '0.1', currency: false, required: true },
  def: { label: 'DEF cost ($/month)', value: '120', step: '0.01' },
  oil_rate: { label: 'Oil &amp; service reserve ($/business mile)', value: '0.023', step: '0.001' },
  tires_rate: { label: 'Tire reserve ($/business mile)', value: '0.045', step: '0.001' },
  repairs_rate: { label: 'Repair reserve ($/business mile)', value: '0.140', step: '0.001' }
};

for (const field of document.querySelectorAll('[data-truck-input]')) {
  const id = field.dataset.truckInput;
  const { label, value, step, min = '0', currency = true, required } = SHARED_TRUCK_INPUTS[id];
  const prefix = currency ? '<span class="prefix">$</span>' : '';
  const inputClass = currency ? '' : ' class="no-prefix"';
  const requiredAttribute = required ? ' required' : '';
  field.insertAdjacentHTML('afterbegin', `
    <label for="${id}">${label}</label>
    <div class="input-wrap">${prefix}<input type="number" id="${id}" value="${value}" min="${min}" step="${step}"${requiredAttribute}${inputClass}></div>
  `);
}

function getNumericInputValue(id) {
  const element = document.getElementById(id);
  if (!element || element.validity.badInput) return NaN;
  if (element.value.trim() === '') return element.required ? NaN : 0;
  return Number(element.value);
}

function readInputs(mode = 'owner') {
  const fields = CALCULATOR_FIELDS[mode] ?? OWNER_FIELDS;
  return Object.fromEntries(Object.keys(fields).map((id) => [id, getNumericInputValue(id)]));
}

function renderValidation(errors) {
  document.querySelectorAll('.field-error').forEach((element) => element.remove());
  document.querySelectorAll('input').forEach((element) => {
    element.removeAttribute('aria-invalid');
    const descriptions = (element.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== element.id + '-error');
    if (descriptions.length) element.setAttribute('aria-describedby', descriptions.join(' '));
    else element.removeAttribute('aria-describedby');
  });
  const messages = Object.values(errors);
  const summary = document.getElementById('validation-errors');
  summary.hidden = messages.length === 0;
  summary.textContent = messages.length ? messages.join(' ') : '';
  for (const [id, message] of Object.entries(errors)) {
    const input = document.getElementById(id);
    if (!input) continue;
    const error = document.createElement('span');
    error.className = 'field-error';
    error.id = id + '-error';
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
    input.closest('.field').appendChild(error);
  }
}
