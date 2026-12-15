function renderResults(result) {
  const values = {
    'r-revenue-per-mile': 'revenuePerMile', 'r-cost-per-mile': 'costPerMile',
    'r-cash-per-mile': 'cashPerMile'
  };
  for (const [id, key] of Object.entries(values)) {
    setAmount(id, result?.[key], 3, key === 'cashPerMile');
  }
  // Round required rates up so the displayed rate can fund the corresponding costs.
  setAmount('r-break-even', roundUpTarget(result?.breakEvenRate, 3), 3);
  setAmount('r-owner-target-rate', roundUpTarget(result?.ownerTargetRate, 3), 3);
  const amounts = {
    'r-monthly-revenue': 'grossRevenue', 'r-weekly-revenue': 'weeklyRevenue',
    'r-annual-revenue': 'annualGrossRevenue', 'r-total': 'total',
    'r-weekly-cost': 'weeklyCost', 'r-annual': 'annualTotal',
    'r-cash-before-draw': 'cashBeforeDraw', 'r-cash-after-draw': 'cashAfterDraw',
    'r-weekly-cash-before': 'weeklyCashBeforeDraw', 'r-weekly-cash-after': 'weeklyCashAfterDraw',
    'r-monthly-fuel': 'fuel', 'r-weekly-fuel': 'weeklyFuel',
    'reserve-oil-monthly': 'oilReserve', 'reserve-tires-monthly': 'tiresReserve',
    'reserve-repairs-monthly': 'repairsReserve'
  };
  for (const [id, key] of Object.entries(amounts)) {
    setAmount(id, result?.[key], 2, key.startsWith('cash') || key.startsWith('weeklyCash'));
  }
  setAmount('r-cash-after-draw-pct', result?.cashAfterDrawPct, 1, true, formatPercent);
  setAmount('r-cash-after-draw-per-mile', result?.cashAfterDrawPerMile, 2, true);
  document.getElementById('r-fuel-cost-per-mile').textContent = formatPerMile(result?.fuelCostPerMile);
}

function renderCompanyDriver(result) {
  setAmount('company-monthly-pay', result?.grossPay);
  setAmount('company-weekly-pay', result?.weeklyPay);
  setAmount('company-annual-pay', result?.annualPay);
  setAmount('company-pay-per-mile', result?.payPerMile, 3);
}

function renderCarrierCost(result) {
  setAmount('carrier-cost-per-mile', result?.costPerMile, 3);
  setAmount('carrier-total-cost', result?.total);
  setAmount('carrier-revenue-fee', result?.revenueFee);
  setAmount('carrier-driver-cost', result?.driverCost);
  setAmount('carrier-gross-wages', result?.grossWages);
  setAmount('carrier-employer-costs', result?.employerCosts);
  setAmount('carrier-cash-remaining', result?.cashRemaining, 2, true);
  setAmount('carrier-cash-pct', result?.cashRemainingPct, 1, true, formatPercent);
  setAmount('carrier-cash-per-mile', result?.cashRemainingPerMile, 2, true);
}
