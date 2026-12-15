const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { readCalculatorPage } = require('./calculator-page-fixture.cjs');

const root = path.join(__dirname, '..');
const context = vm.createContext({});
for (const file of ['constants.js', 'calculations.js', 'utils.js']) {
  vm.runInContext(readFileSync(path.join(root, 'js', file), 'utf8'), context);
}
const ownerIds = vm.runInContext('Object.keys(OWNER_FIELDS)', context);
const carrierIds = vm.runInContext('Object.keys(CARRIER_FIELDS)', context);
const base = Object.fromEntries(ownerIds.map((id) => [id, 0]));
const carrierBase = Object.fromEntries(carrierIds.map((id) => [id, 0]));
const scenario = {
  ...base, miles: 200, dead_miles: 100, revenue: 1000, mpg: 10, fuel_price: 4,
  def: 30, oil_rate: 0.02, tires_rate: 0.03, repairs_rate: 0.15,
  other_fixed: 240, carrier_pct: 10, escrow: 50, owner_draw: 300
};
const close = (actual, expected) => assert.ok(
  Math.abs(actual - expected) < 1e-8, `${actual} should equal ${expected}`
);

test('the agreed all-mile cash budget reconciles, including deadhead exactly once', () => {
  const result = context.calculate(scenario);
  assert.equal(result.valid, true);
  assert.equal(result.totalMiles, 300);
  close(result.revenuePerMile, 10 / 3);
  close(result.deadPct, 100 / 3);
  close(result.fuel, 150);
  close(result.maintenance, 60);
  close(result.deadMileCost, 70);
  close(result.baseCost, 450);
  close(result.carrierTotal, 100);
  close(result.total, 550);
  close(result.breakdown.reduce((sum, value) => sum + value, 0), 550);
  close(result.cashBeforeDraw, 400);
  close(result.cashAfterDraw, 100);
  close(result.cashPerMile, 4 / 3);
  close(result.breakEvenRate, 5 / 3);
  close(result.ownerTargetRate, 40 / 9);
});

test('the target revenue funds costs, percentage fees, escrow, and owner draw', () => {
  const result = context.calculate({ ...scenario, revenue: 8000 / 9 });
  close(result.cashAfterDraw, 0);
  const businessOnly = context.calculate({ ...scenario, revenue: 500 });
  close(businessOnly.grossRevenue - businessOnly.total, 0);
});

function renderOwnerResults(inputs) {
  const elements = new Map();
  const displayContext = vm.createContext({
    document: {
      getElementById(id) {
        if (!elements.has(id)) {
          const classes = new Set();
          elements.set(id, {
            textContent: '',
            classList: {
              toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); },
              contains(name) { return classes.has(name); }
            }
          });
        }
        return elements.get(id);
      }
    }
  });
  for (const file of ['constants.js', 'calculations.js', 'utils.js', 'renderResults.js', 'renderDeadMiles.js']) {
    vm.runInContext(readFileSync(path.join(root, 'js', file), 'utf8'), displayContext);
  }
  const result = displayContext.calculate(inputs);
  displayContext.renderResults(result.valid ? result : null);
  displayContext.renderDeadMiles(result.valid ? result : null);
  return { result, elements };
}

test('the owner rate guide shows business break-even separately from the loaded-mile minimum', () => {
  const ownerPage = readCalculatorPage('owner-operator.html');
  const rateGuide = ownerPage.match(/<details class="rate-details">([\s\S]*?)<\/details>/)?.[1];
  assert.ok(rateGuide?.includes('id="r-break-even"'), 'business break-even is shown in the rate guide');

  for (const [changes, breakEven, loadedMinimum] of [
    [{}, '$1.667', '$4.445'],
    [{ revenue: 0, escrow: 150, owner_draw: 400 }, '$1.667', '$5.556'],
    [{ miles: 0 }, '$3.667', '—'],
    [{ miles: 0, dead_miles: 0 }, '—', '—'],
    [{ mpg: 0 }, '—', '—']
  ]) {
    const { elements } = renderOwnerResults({ ...scenario, ...changes });
    assert.equal(elements.get('r-break-even')?.textContent, breakEven);
    assert.equal(elements.get('r-owner-target-rate').textContent, loadedMinimum);
  }
});

test('the owner rate guide rounds up only when another thousandth is needed to break even', () => {
  for (const [monthlyCosts, fee, expected] of [
    [6700, 33, '$1.000'],
    [6700.01, 33, '$1.001'],
    [700, 93, '$1.000']
  ]) {
    const { elements } = renderOwnerResults({
      ...base, miles: 9000, dead_miles: 1000, revenue: 10000, mpg: 10,
      other_fixed: monthlyCosts, carrier_pct: fee
    });
    assert.equal(elements.get('r-break-even').textContent, expected);
  }
});

test('after-draw cash metrics use gross revenue and all business miles', () => {
  const inputs = {
    ...base, miles: 9000, dead_miles: 1000, revenue: 25000, mpg: 10, fuel_price: 4,
    repairs_rate: 0.05, other_fixed: 10000, carrier_pct: 10, escrow: 500, owner_draw: 5000
  };
  for (const [changes, expectedPercent, expectedPerMile] of [
    [{}, '10.0%', '$0.25'],
    [{ owner_draw: 10000 }, '-10.0%', '-$0.25'],
    [{ owner_draw: 7508 }, '-0.0%', '-$0.00'],
    [{ owner_draw: 7500 }, '0.0%', '$0.00'],
    [{ revenue: 0 }, '—', '-$2.00'],
    [{ miles: 0, dead_miles: 0 }, '28.0%', '—']
  ]) {
    const { result, elements } = renderOwnerResults({ ...inputs, ...changes });
    assert.equal(result.valid, true);
    for (const [id, expected] of [
      ['r-cash-after-draw-pct', expectedPercent],
      ['r-cash-after-draw-per-mile', expectedPerMile]
    ]) {
      const element = elements.get(id);
      assert.equal(element.textContent, expected);
      assert.equal(element.classList.contains('profit-negative'), expected.startsWith('-'));
      assert.equal(element.classList.contains('profit-positive'), expected !== '—' && !expected.startsWith('-'));
    }
  }
});

const displayedAmount = (elements, id) => {
  const text = elements.get(id)?.textContent;
  assert.ok(text && text !== '—', `${id} should show an amount`);
  return Number(text.replace(/[$,]/g, ''));
};

test('the displayed target rate funds all business miles from loaded-mile revenue', () => {
  for (const inputs of [
    { ...base, miles: 2, dead_miles: 1, mpg: 1, revenue: 1, owner_draw: 1 },
    { ...scenario, dead_miles: 50 },
    { ...scenario, miles: 10000, dead_miles: 1000, other_fixed: 15000, owner_draw: 6000 }
  ]) {
    const { result, elements } = renderOwnerResults(inputs);
    const displayedRate = displayedAmount(elements, 'r-owner-target-rate');
    const funded = context.calculate({ ...inputs, revenue: displayedRate * inputs.miles });
    assert.ok(funded.cashAfterDraw >= -1e-8, `Displayed rate leaves a shortfall of ${funded.cashAfterDraw}`);
    assert.ok(displayedRate - result.ownerTargetRate < 0.001 + 1e-8);
  }
});

test('the monthly gross target funds the draw including periods with zero loaded miles', () => {
  for (const inputs of [
    scenario,
    { ...scenario, dead_miles: 50 },
    { ...scenario, carrier_pct: 25, escrow: 125 },
    { ...scenario, miles: 0, dead_miles: 0 },
    { ...scenario, miles: 0 },
    { ...base, miles: 100, mpg: 10, other_fixed: 0.1, owner_draw: 0.2, escrow: 1 }
  ]) {
    const result = context.calculate(inputs);
    const revenue = result.ownerTargetRevenue;
    const funded = context.calculate({ ...inputs, revenue });
    assert.ok(funded.cashAfterDraw >= -1e-8, `Monthly target leaves a shortfall of ${funded.cashAfterDraw}`);
    const fundedDisplay = renderOwnerResults({ ...inputs, revenue }).elements;
    assert.doesNotMatch(fundedDisplay.get('r-cash-after-draw').textContent, /^-/);
    assert.equal(fundedDisplay.get('r-cash-after-draw').classList.contains('profit-negative'), false);
  }
  const invalid = renderOwnerResults({ ...scenario, mpg: 0 });
  assert.equal(invalid.elements.get('r-owner-target-rate').textContent, '—');
  const shortfall = renderOwnerResults({ ...scenario, revenue: 8000 / 9 - 1 }).elements;
  assert.equal(shortfall.get('r-cash-after-draw').textContent, '-$0.90');
  assert.equal(shortfall.get('r-cash-after-draw').classList.contains('profit-negative'), true);
});

test('more deadhead raises the loaded-mile target and covers the required monthly gross', () => {
  const before = context.calculate(scenario);
  const inputs = { ...scenario, dead_miles: 200 };
  const after = context.calculate(inputs);
  assert.ok(after.ownerTargetRate > before.ownerTargetRate);
  assert.ok(after.ownerTargetRevenue > before.ownerTargetRevenue);
  close(after.ownerTargetRate * inputs.miles, after.ownerTargetRevenue);
  close(context.calculate({ ...inputs, revenue: after.ownerTargetRevenue }).cashAfterDraw, 0);
  close(context.calculate({ ...inputs, revenue: after.ownerTargetRate * inputs.miles }).cashAfterDraw, 0);
});

test('a $6,000 owner draw is funded at the displayed loaded-mile target as deadhead grows', () => {
  const html = readCalculatorPage('owner-operator.html');
  const defaults = Object.fromEntries([...html.matchAll(/<input\b[^>]*>/g)].map(([tag]) => [
    tag.match(/\bid="([^"]+)"/)[1], Number(tag.match(/\bvalue="([^"]+)"/)[1])
  ]));
  let previousTarget = 0;
  for (const dead_miles of [0, 100, 1000, 2000]) {
    const inputs = { ...defaults, dead_miles, owner_draw: 6000 };
    const { result, elements } = renderOwnerResults(inputs);
    assert.equal(result.valid, true);
    const rate = displayedAmount(elements, 'r-owner-target-rate');
    assert.ok(rate > previousTarget);
    previousTarget = rate;
    close(result.ownerTargetRate * inputs.miles, result.ownerTargetRevenue);
    const funded = context.calculate({ ...inputs, revenue: rate * inputs.miles });
    assert.ok(funded.cashBeforeDraw >= 6000 - 1e-8);
    assert.ok(funded.cashAfterDraw >= -1e-8);
  }
});

test('deadhead with no added running costs keeps the loaded-mile target unchanged', () => {
  const inputs = { ...base, miles: 100, mpg: 10, other_fixed: 100, owner_draw: 6000 };
  const before = context.calculate(inputs);
  const after = context.calculate({ ...inputs, dead_miles: 100 });
  assert.equal(after.ownerTargetRevenue, before.ownerTargetRevenue);
  assert.equal(after.ownerTargetRate, before.ownerTargetRate);
});

test('extra empty miles increase running costs and reserves without adding revenue', () => {
  const before = context.calculate(scenario);
  const after = context.calculate({ ...scenario, dead_miles: 200 });
  assert.equal(after.grossRevenue, before.grossRevenue);
  close(after.total - before.total, 60);
  close(after.maintenance - before.maintenance, 20);
  close(before.cashBeforeDraw - after.cashBeforeDraw, 60);
});

test('owner draw and refundable escrow stay outside business costs and freight revenue', () => {
  const before = context.calculate(scenario);
  const after = context.calculate({ ...scenario, owner_draw: 350, escrow: 100 });
  assert.equal(after.total, before.total);
  assert.equal(after.grossRevenue, before.grossRevenue);
  assert.equal(after.breakEvenRate, before.breakEvenRate);
  assert.equal(after.escrowContribution, 100);
  close(after.cashBeforeDraw, 350);
  close(after.cashAfterDraw, 0);
});

test('escrow contributions change the target and available cash without changing per-mile revenue or costs', () => {
  const noEscrow = context.calculate({ ...scenario, escrow: 0 });
  const escrow = context.calculate({ ...scenario, escrow: 150 });
  close(escrow.ownerTargetRevenue - noEscrow.ownerTargetRevenue, 150 / 0.9);
  close(escrow.ownerTargetRate - noEscrow.ownerTargetRate, 150 / 0.9 / scenario.miles);
  close(noEscrow.cashBeforeDraw - escrow.cashBeforeDraw, 150);
  close(noEscrow.cashAfterDraw - escrow.cashAfterDraw, 150);
  close(noEscrow.cashPerMile - escrow.cashPerMile, 150 / 300);
  assert.equal(escrow.costPerMile, noEscrow.costPerMile);
  assert.equal(escrow.revenuePerMile, noEscrow.revenuePerMile);
});

test('the deadhead callout shows the budgeted fuel, DEF, and maintenance cost', () => {
  const { elements } = renderOwnerResults(scenario);
  assert.equal(elements.get('ds-dead-cost').textContent, '$70.00');
  assert.equal(elements.get('ds-dead-cost-weekly').textContent, '$16.15/week');
  assert.match(elements.get('dead-callout').textContent, /fuel, DEF, and maintenance reserves for empty miles/);
});

test('owner draw alone is valid and remains outside business costs', () => {
  const baseline = context.calculate({ ...scenario, owner_draw: 0 });
  const draw = context.calculate(scenario);
  assert.equal(baseline.valid, true);
  assert.equal(draw.valid, true);
  assert.equal(draw.ownerDraw, 300);
  close(draw.total, baseline.total);
  close(draw.costPerMile, baseline.costPerMile);
  close(baseline.cashAfterDraw - draw.cashAfterDraw, 300);
});

test('zero mileage keeps monetary costs but has no per-mile or percentage result', () => {
  const result = context.calculate({ ...scenario, miles: 0, dead_miles: 0 });
  assert.equal(result.valid, true);
  assert.equal(result.miles, 0);
  assert.equal(result.totalMiles, 0);
  assert.equal(result.grossRevenue, 1000);
  assert.equal(result.fuel, 30);
  assert.equal(result.maintenance, 0);
  assert.equal(result.deadMileCost, 0);
  for (const key of ['revenuePerMile', 'costPerMile', 'cashPerMile', 'breakEvenRate', 'ownerTargetRate', 'fuelCostPerMile', 'deadPct']) {
    assert.equal(result[key], null, key);
  }
});

test('all-empty business mileage is valid and does not manufacture a loaded mile', () => {
  const result = context.calculate({ ...scenario, miles: 0 });
  assert.equal(result.valid, true);
  assert.equal(result.totalMiles, 100);
  assert.equal(result.miles, 0);
  assert.equal(result.revenuePerMile, 10);
  assert.equal(result.deadPct, 100);
  close(result.deadMileCost, result.fuel + result.maintenance);
  assert.equal(result.ownerTargetRate, null);
  assert.ok(result.ownerTargetRevenue > 0);
  const { elements } = renderOwnerResults({ ...scenario, miles: 0 });
  assert.equal(elements.get('r-owner-target-rate').textContent, '—');
});

test('annual fees are counted once and weekly projections agree with annual totals', () => {
  const result = context.calculate({ ...base, mpg: 10, miles: 100, truck_reg: 1200, revenue: 500 });
  assert.equal(result.annualMonthly, 100);
  assert.equal(result.total, 100);
  assert.equal(result.annualTotal, 1200);
  close(result.weeklyCost * 52, 1200);
  close(result.weeklyRevenue * 52, result.annualGrossRevenue);
  close(result.weeklyCashBeforeDraw * 52, result.cashBeforeDraw * 12);
});

test('invalid owner inputs are rejected rather than silently replaced', () => {
  for (const [field, value] of [
    ['miles', -1], ['dead_miles', -1], ['mpg', 0], ['mpg', -2],
    ['carrier_pct', 100], ['carrier_pct', 101], ['carrier_pct', -1],
    ['dead_target_pct', 101], ['revenue', NaN], ['fuel_price', Infinity],
    ['repairs_rate', -0.01], ['escrow', -1], ['owner_draw', -1]
  ]) {
    const result = context.calculate({ ...scenario, [field]: value });
    assert.equal(result.valid, false, `${field}=${value}`);
    assert.ok(result.errors[field]);
  }
  assert.equal(context.calculate({ ...scenario, revenue: 1e308 }).valid, false);
  assert.equal(context.calculate({ ...scenario, carrier_pct: 99.99 }).valid, true);
});

test('company drivers use only total mileage and their dollar-per-mile pay rate', () => {
  const result = context.calculateCompanyDriver({ company_miles: 300, company_rate: 0.60, mpg: 0, carrier_pct: 100 });
  assert.equal(result.valid, true);
  assert.equal(result.grossPay, 180);
  assert.equal(result.payPerMile, 0.60);
  close(result.weeklyPay * 52, result.annualPay);
  const zero = context.calculateCompanyDriver({ company_miles: 0, company_rate: 0.60 });
  assert.equal(zero.grossPay, 0);
  assert.equal(zero.payPerMile, null);
  for (const input of [
    { company_miles: -1, company_rate: 0.60 },
    { company_miles: 1, company_rate: -1 },
    { company_miles: NaN, company_rate: 1 },
    { company_miles: 1e308, company_rate: 10 }
  ]) assert.equal(context.calculateCompanyDriver(input).valid, false);
});

test('the carrier budget includes gross mileage wages and employer costs once', () => {
  const inputs = {
    ...carrierBase, miles: 10000, dead_miles: 1000, paid_miles: 11000,
    revenue: 18000, mpg: 10, fuel_price: 4, def: 100, oil_rate: 0.05,
    truck_pay: 1000, trailer_pay: 200, primary_liability: 500, cargo_ins: 100,
    truck_reg: 1200, admin: 150, driver_pay_rate: 0.60, employer_costs: 600
  };
  const result = context.calculateCarrierCost(inputs);
  assert.equal(result.valid, true);
  assert.equal(result.baseCost, 7100);
  assert.equal(result.grossWages, 6600);
  assert.equal(result.employerCosts, 600);
  assert.equal(result.driverCost, 7200);
  assert.equal(result.total, 14300);
  assert.equal(result.costPerMile, 1.30);
  assert.equal(result.cashRemaining, 3700);
  close(result.cashRemainingPct, 3700 / 18000 * 100);
  close(result.cashRemainingPerMile, 3700 / 11000);

  const fewerPaidMiles = context.calculateCarrierCost({ ...inputs, paid_miles: 9000 });
  assert.equal(fewerPaidMiles.grossWages, 5400);
  assert.equal(fewerPaidMiles.totalMiles, 11000);
  close(fewerPaidMiles.costPerMile, 13100 / 11000);
});

test('carrier cash ratios use their own denominators', () => {
  const inputs = { ...carrierBase, miles: 900, dead_miles: 100, mpg: 10, employer_costs: 100 };
  const noRevenue = context.calculateCarrierCost(inputs);
  assert.equal(noRevenue.cashRemainingPct, null);
  assert.equal(noRevenue.cashRemainingPerMile, -0.1);
  const noMileage = context.calculateCarrierCost({ ...inputs, miles: 0, dead_miles: 0, revenue: 1000 });
  assert.equal(noMileage.costPerMile, null);
  assert.equal(noMileage.cashRemainingPct, 90);
  assert.equal(noMileage.cashRemainingPerMile, null);
  assert.equal(context.calculateCarrierCost({ ...inputs, employer_costs: -1 }).valid, false);
});

test('a leased-on load allocates the truck budget and applies the carrier fee to gross offer pay', () => {
  const result = context.calculateLoadOffer(
    { grossOffer: 1500, loadedMiles: 500, deadheadMiles: 100 },
    { costBeforeFee: 2000, totalMiles: 1000, feeRate: 0.12 }
  );
  assert.equal(result.valid, true);
  assert.equal(result.tripMiles, 600);
  assert.equal(result.tripCost, 1200);
  assert.equal(result.carrierFee, 180);
  assert.equal(result.estimatedProfit, 120);
  assert.equal(result.profitMargin, 8);
  assert.equal(result.profitPerMile, 0.20);
  assert.equal(context.roundUpTarget(result.minimumGrossOffer, 2), 1363.64);
});

test('monthly-only errors leave load estimates available from valid truck costs', () => {
  const offer = { grossOffer: 1500, loadedMiles: 500, deadheadMiles: 100 };
  const ownerInputs = {
    ...base, miles: 900, dead_miles: 100, mpg: 10, other_fixed: 2000, carrier_pct: 12
  };
  const carrierInputs = {
    ...carrierBase, miles: 900, dead_miles: 100, mpg: 10, other_fixed: 1400,
    paid_miles: 1000, driver_pay_rate: 0.50, employer_costs: 100
  };
  for (const [calculateMonthly, inputs, invalidMonthly, blocked, expected] of [
    [context.calculate, ownerInputs,
      [{ revenue: NaN }, { escrow: -1 }, { owner_draw: -1 }, { dead_target_pct: 101 }, { revenue: 1e308 }],
      [{ mpg: 0 }, { fuel_price: NaN }, { carrier_pct: 100 }], 120],
    [context.calculateCarrierCost, carrierInputs,
      [{ revenue: NaN }], [{ mpg: 0 }, { employer_costs: -1 }, { paid_miles: NaN }], 300]
  ]) {
    for (const changes of invalidMonthly) {
      const monthly = calculateMonthly({ ...inputs, ...changes });
      assert.equal(monthly.valid, false);
      assert.equal(context.calculateLoadOffer(offer, monthly.loadBudget).estimatedProfit, expected);
    }
    for (const changes of [...blocked, { miles: 0, dead_miles: 0 }]) {
      const monthly = calculateMonthly({ ...inputs, ...changes });
      assert.ok(context.calculateLoadOffer(offer, monthly.loadBudget).errors.budget);
    }
  }
});

test('a load at an exact-cent minimum breaks even and a fractional-cent minimum rounds up', () => {
  for (const [costBeforeFee, feeRate, loadedMiles, grossOffer, nextCent] of [
    [1078, 0.12, 600, 735, 735.01],
    [1100, 0, 400, 440, 440.01],
    [70, 0.93, 1000, 1000, 1000.01]
  ]) {
    const offer = { grossOffer, loadedMiles, deadheadMiles: 0 };
    const budget = { costBeforeFee, totalMiles: 1000, feeRate };
    const exact = context.calculateLoadOffer(offer, budget);
    assert.equal(context.roundUpTarget(exact.minimumGrossOffer, 2), grossOffer);
    assert.equal(exact.estimatedProfit, 0);

    const higherCost = context.calculateLoadOffer(offer, { ...budget, costBeforeFee: costBeforeFee + 0.0001 });
    assert.equal(context.roundUpTarget(higherCost.minimumGrossOffer, 2), nextCent);
    assert.ok(higherCost.estimatedProfit < 0);
  }
});

test('load estimates require a monthly mileage basis and positive loaded miles', () => {
  const offer = { grossOffer: 0, loadedMiles: 100, deadheadMiles: 0 };
  const budget = { costBeforeFee: 2000, totalMiles: 1000, feeRate: 0.12 };
  const noPay = context.calculateLoadOffer(offer, budget);
  assert.equal(noPay.valid, true);
  assert.equal(noPay.estimatedProfit, -200);
  assert.equal(noPay.profitMargin, null);
  assert.equal(noPay.profitPerMile, -2);
  assert.equal(context.calculateLoadOffer(offer, null).valid, false);
  assert.equal(context.calculateLoadOffer(offer, { ...budget, totalMiles: 0 }).valid, false);
  assert.equal(context.calculateLoadOffer({ ...offer, loadedMiles: 0 }, budget).valid, false);
  assert.equal(context.calculateLoadOffer({ ...offer, deadheadMiles: -1 }, budget).valid, false);
});

test('a company load allocates the carrier budget including driver wages and employer costs', () => {
  const carrier = context.calculateCarrierCost({
    ...carrierBase, miles: 10000, dead_miles: 1000, paid_miles: 11000,
    revenue: 26000, mpg: 10, other_fixed: 14800, driver_pay_rate: 0.60, employer_costs: 600
  });
  assert.equal(carrier.total, 22000);
  const result = context.calculateLoadOffer(
    { grossOffer: 1500, loadedMiles: 500, deadheadMiles: 100 },
    { costBeforeFee: carrier.total, totalMiles: carrier.totalMiles, feeRate: 0 }
  );
  assert.equal(result.valid, true);
  assert.equal(result.tripCost, 1200);
  assert.equal(result.carrierFee, 0);
  assert.equal(result.minimumGrossOffer, 1200);
  assert.equal(result.estimatedProfit, 300);
  assert.equal(result.profitMargin, 20);
  assert.equal(result.profitPerMile, 0.50);
});

test('the carrier applies a gross revenue fee once to monthly revenue and once to a load', () => {
  const inputs = {
    ...carrierBase, miles: 10000, dead_miles: 1000, paid_miles: 11000,
    revenue: 26000, mpg: 10, other_fixed: 14800, driver_pay_rate: 0.60, employer_costs: 600,
    revenue_fee_pct: 5
  };
  const offer = { grossOffer: 1500, loadedMiles: 500, deadheadMiles: 100 };
  const carrier = context.calculateCarrierCost(inputs);
  assert.equal(carrier.valid, true);
  assert.equal(carrier.driverCost, 7200);
  assert.equal(carrier.revenueFee, 1300);
  assert.equal(carrier.total, 23300);
  assert.equal(carrier.cashRemaining, 2700);

  const load = context.calculateLoadOffer(offer, carrier.loadBudget);
  assert.equal(load.tripCost, 1200);
  assert.equal(load.carrierFee, 75);
  assert.equal(load.estimatedProfit, 225);
  assert.equal(load.profitMargin, 15);
  assert.equal(load.profitPerMile, 0.375);

  const withoutRevenue = context.calculateCarrierCost({ ...inputs, revenue: NaN });
  assert.equal(context.calculateLoadOffer(offer, withoutRevenue.loadBudget).estimatedProfit, 225);
  for (const revenue_fee_pct of [-1, NaN, 100]) {
    const invalid = context.calculateCarrierCost({ ...inputs, revenue_fee_pct });
    assert.ok(invalid.errors.revenue_fee_pct);
    assert.ok(context.calculateLoadOffer(offer, invalid.loadBudget).errors.budget);
  }

  const { revenue_fee_pct, ...previousInputs } = inputs;
  const withoutFee = context.calculateCarrierCost(previousInputs);
  assert.equal(withoutFee.revenueFee, 0);
  assert.equal(context.calculateLoadOffer(offer, withoutFee.loadBudget).estimatedProfit, 300);
});

test('calculator pages expose valid defaults for their own calculation schema', () => {
  function readPageInputs(file) {
    const html = readCalculatorPage(file);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(ids.length, new Set(ids).size, `${file} should have unique element IDs`);
    const inputIds = [];
    const defaults = {};
    for (const match of html.matchAll(/<input\b[^>]*>/g)) {
      const id = match[0].match(/\bid="([^"]+)"/)[1];
      inputIds.push(id);
      defaults[id] = Number(match[0].match(/\bvalue="([^"]+)"/)[1]);
    }
    return { html, inputIds, defaults };
  }

  const ownerPage = readPageInputs('owner-operator.html');
  const carrierPage = readPageInputs('carrier-cost.html');
  const companyPage = readPageInputs('company-driver.html');
  const companyIds = vm.runInContext('Object.keys(COMPANY_FIELDS)', context);
  assert.deepEqual([...ownerPage.inputIds].sort(), [...ownerIds, 'broker_rate'].sort());
  assert.deepEqual([...carrierPage.inputIds].sort(), [...carrierIds].sort());
  assert.deepEqual([...companyPage.inputIds].sort(), [...companyIds].sort());
  const ownerBudget = context.calculate(ownerPage.defaults);
  assert.equal(ownerBudget.valid, true);
  const optionalCharges = { cargo_ins: 150, primary_liability: 240, ifta_fee: 20, ucr: 60, ifta_sticker: 12 };
  for (const id of Object.keys(optionalCharges)) {
    assert.equal(ownerPage.defaults[id], 0, id);
  }
  const budgetWithCharges = context.calculate({ ...ownerPage.defaults, ...optionalCharges });
  close(budgetWithCharges.total - ownerBudget.total, 150 + 240 + 20 + (60 + 12) / 12);
  assert.equal(context.calculateCompanyDriver(companyPage.defaults).valid, true);
  assert.doesNotMatch(ownerPage.html, /company-panel|mode-switch|mode-company/);
  assert.match(ownerPage.html, /href="carrier-cost\.html"/);
  assert.match(carrierPage.html, /href="owner-operator\.html">Leased-on Owner-Operator/);
  const carrierBudget = context.calculateCarrierCost(carrierPage.defaults);
  assert.equal(carrierBudget.valid, true);
  assert.equal(carrierBudget.driverCost, 7200);
  assert.equal(carrierPage.defaults.revenue_fee_pct, 0);
  assert.doesNotMatch(companyPage.html, /owner-panel|mode-switch|mode-owner/);
  assert.equal(context.formatCurrency(Infinity), '—');
  assert.equal(context.formatCurrency(null), '—');
  assert.equal(context.formatPerMile(NaN), '—');
});
