const calculatorType = document.body.dataset.calculator;
const calculateForPage = {
  owner: calculate,
  carrier: calculateCarrierCost,
  company: calculateCompanyDriver
};
const loadOfferSection = document.getElementById('load-offer');
const updateLoadOfferBudget = loadOfferSection
  ? mountLoadOffer(loadOfferSection, calculatorType === 'owner')
  : null;
let brokerRate = null;
let brokerRateInvalid = false;
let milesUnavailable = false;
let derivingRateDuringMileageEntry = false;

function syncBrokerRate(changedId) {
  if (calculatorType !== 'owner') return;
  const rateInput = document.getElementById('broker_rate');
  const revenueInput = document.getElementById('revenue');
  if (!rateInput || !revenueInput) return;
  const miles = getNumericInputValue('miles');
  const revenue = getNumericInputValue('revenue');
  const hasMiles = Number.isFinite(miles) && miles > 0;
  rateInput.disabled = !hasMiles;

  if (!hasMiles) {
    milesUnavailable = true;
    // Discard any provisional rate calculated from partially entered mileage.
    if (changedId === 'revenue' || derivingRateDuringMileageEntry) brokerRate = null;
    derivingRateDuringMileageEntry = false;
    brokerRateInvalid = false;
    rateInput.value = '';
  } else if (changedId === 'broker_rate') {
    milesUnavailable = false;
    derivingRateDuringMileageEntry = false;
    const rate = getNumericInputValue('broker_rate');
    brokerRateInvalid = rateInput.value.trim() === '' || !Number.isFinite(rate) || rate < 0;
    brokerRate = brokerRateInvalid ? null : rate;
    if (!brokerRateInvalid) {
      const amount = rate * miles;
      revenueInput.value = Number.isFinite(amount) ? String(Number(amount.toPrecision(15))) : '';
    }
  } else if (changedId === 'revenue') {
    milesUnavailable = false;
    derivingRateDuringMileageEntry = false;
    brokerRateInvalid = false;
    brokerRate = Number.isFinite(revenue) && revenue >= 0 ? revenue / miles : null;
    rateInput.value = brokerRate !== null && Number.isFinite(brokerRate)
      ? String(Number(brokerRate.toFixed(4))) : '';
  } else if (changedId === 'miles' && milesUnavailable) {
    milesUnavailable = false;
    brokerRateInvalid = false;
    if (brokerRate !== null) {
      derivingRateDuringMileageEntry = false;
      rateInput.value = String(Number(brokerRate.toFixed(4)));
      const amount = brokerRate * miles;
      revenueInput.value = Number.isFinite(amount) ? String(Number(amount.toPrecision(15))) : '';
    } else {
      derivingRateDuringMileageEntry = true;
      brokerRate = Number.isFinite(revenue) && revenue >= 0 ? revenue / miles : null;
      rateInput.value = brokerRate !== null && Number.isFinite(brokerRate)
        ? String(Number(brokerRate.toFixed(4))) : '';
    }
  } else if (changedId === 'miles' && derivingRateDuringMileageEntry) {
    brokerRateInvalid = false;
    brokerRate = Number.isFinite(revenue) && revenue >= 0 ? revenue / miles : null;
    rateInput.value = brokerRate !== null && Number.isFinite(brokerRate)
      ? String(Number(brokerRate.toFixed(4))) : '';
  } else if (changedId === 'miles' && brokerRate !== null) {
    const amount = brokerRate * miles;
    revenueInput.value = Number.isFinite(amount) ? String(Number(amount.toPrecision(15))) : '';
  } else if (changedId !== 'miles') {
    brokerRateInvalid = false;
    brokerRate = Number.isFinite(revenue) && revenue >= 0 ? revenue / miles : null;
    rateInput.value = brokerRate !== null && Number.isFinite(brokerRate)
      ? String(Number(brokerRate.toFixed(4))) : '';
  }
}

function runCalculator() {
  const inputs = readInputs(calculatorType);
  let result = (calculateForPage[calculatorType] ?? calculate)(inputs);
  if (calculatorType === 'owner' && brokerRateInvalid) {
    result = { valid: false, errors: { ...result.errors, broker_rate: 'Enter a valid non-negative broker rate.' } };
  }
  renderValidation(result.errors);
  const displayResult = result.valid ? result : null;
  if (calculatorType === 'company') {
    renderCompanyDriver(displayResult);
  } else if (calculatorType === 'carrier') {
    renderCarrierCost(displayResult);
  } else {
    renderResults(displayResult);
    renderBreakdown(displayResult, inputs);
    renderDeadMiles(displayResult);
  }
  if (updateLoadOfferBudget) {
    const isLeasedOn = calculatorType === 'owner';
    updateLoadOfferBudget(displayResult && {
      totalMiles: displayResult.totalMiles,
      costBeforeFee: isLeasedOn ? displayResult.baseCost : displayResult.total,
      feeRate: isLeasedOn ? inputs.carrier_pct / 100 : 0
    });
  }
}

document.querySelectorAll('input').forEach((element) => {
  if (loadOfferSection?.contains(element)) return;
  element.min = element.min || '0';
  const label = element.closest('.field')?.querySelector('label');
  if (label) label.htmlFor = element.id;
  element.addEventListener('input', () => {
    if (['miles', 'revenue', 'broker_rate'].includes(element.id)) syncBrokerRate(element.id);
    runCalculator();
  });
  element.addEventListener('blur', () => {
    if (element.id === 'miles') derivingRateDuringMileageEntry = false;
  });
});

syncBrokerRate();
requestAnimationFrame(runCalculator);
