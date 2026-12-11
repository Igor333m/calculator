function validateInputs(inputs, fields) {
  const errors = {};
  for (const [id, label] of Object.entries(fields)) {
    if (!Number.isFinite(inputs[id])) {
      errors[id] = 'Enter a valid number for ' + label.toLowerCase() + '.';
    } else if (inputs[id] < 0) {
      errors[id] = label + ' cannot be negative.';
    }
  }
  if ('mpg' in fields && Number.isFinite(inputs.mpg) && inputs.mpg <= 0) {
    errors.mpg = 'Truck MPG must be greater than zero.';
  }
  if ('carrier_pct' in fields && Number.isFinite(inputs.carrier_pct) && inputs.carrier_pct >= 100) {
    errors.carrier_pct = 'Carrier percentage must be less than 100%.';
  }
  if ('dead_target_pct' in fields && Number.isFinite(inputs.dead_target_pct) && inputs.dead_target_pct > 100) {
    errors.dead_target_pct = 'Deadhead target must be between 0% and 100%.';
  }
  return errors;
}

function finishCalculation(result) {
  const amounts = Object.values(result).flat();
  if (amounts.some((value) => typeof value === 'number' && !Number.isFinite(value))) {
    return { valid: false, errors: { calculation: 'These amounts are too large to calculate. Enter smaller values.' } };
  }
  return { ...result, valid: true, errors: {} };
}

function calculateTruckCosts(inputs, { additionalInsurance = 0, additionalAnnual = 0 } = {}) {
  const totalMiles = inputs.miles + inputs.dead_miles;
  const fuel = totalMiles / inputs.mpg * inputs.fuel_price + inputs.def;
  const monthlyInsurance = additionalInsurance + inputs.trailer_interchange + inputs.phys_damage + inputs.cargo_ins +
    inputs.primary_liability + inputs.trailer_phys;
  const equipmentFixed = inputs.truck_pay + inputs.trailer_pay +
    inputs.ifta_fee + inputs.parking + inputs.other_fixed;
  const annualMonthly = (inputs.truck_reg + inputs.ucr + inputs.ifta_sticker +
    additionalAnnual + inputs.hvut + inputs.other_annual) / 12;
  const oilReserve = inputs.oil_rate * totalMiles;
  const tiresReserve = inputs.tires_rate * totalMiles;
  const repairsReserve = inputs.repairs_rate * totalMiles;
  const maintenanceRate = inputs.oil_rate + inputs.tires_rate + inputs.repairs_rate;
  const maintenance = oilReserve + tiresReserve + repairsReserve;
  const otherOps = inputs.tolls + inputs.admin + inputs.eld + inputs.other_variable;
  const baseCost = fuel + monthlyInsurance + equipmentFixed + annualMonthly +
    maintenance + otherOps;
  return {
    totalMiles, fuel, monthlyInsurance, equipmentFixed, annualMonthly, oilReserve,
    tiresReserve, repairsReserve, maintenance, maintenanceRate, otherOps, baseCost
  };
}

function cashRatios(cash, revenue, miles) {
  const percent = revenue > 0 ? cash / revenue * 100 : null;
  const perMile = miles > 0 ? cash / miles : null;
  return {
    percent: Number.isFinite(percent) ? percent : null,
    perMile: Number.isFinite(perMile) ? perMile : null
  };
}

function calculate(inputs) {
  const errors = validateInputs(inputs, OWNER_FIELDS);
  if (Object.keys(errors).length) return { valid: false, errors };
  const truck = calculateTruckCosts(inputs, {
    additionalInsurance: inputs.occ_accident + inputs.bobtail + inputs.ntl,
    additionalAnnual: inputs.dot_physical
  });
  const {
    totalMiles, fuel, monthlyInsurance, equipmentFixed, annualMonthly,
    maintenance, maintenanceRate, otherOps, baseCost
  } = truck;
  const miles = inputs.miles;
  const deadMiles = inputs.dead_miles;
  const grossRevenue = inputs.revenue;
  const carrierRate = inputs.carrier_pct / 100;
  const carrierTotal = grossRevenue * carrierRate;
  const total = baseCost + carrierTotal;
  const escrowContribution = inputs.escrow;
  const cashBeforeDraw = grossRevenue - total - escrowContribution;
  const cashAfterDraw = cashBeforeDraw - inputs.owner_draw;
  const afterDraw = cashRatios(cashAfterDraw, grossRevenue, totalMiles);
  const breakEvenRevenue = baseCost / (1 - carrierRate);
  const ownerTargetRevenue = (baseCost + escrowContribution + inputs.owner_draw) / (1 - carrierRate);
  const perMile = (amount) => totalMiles > 0 ? amount / totalMiles : null;
  const fuelCostPerMile = perMile(fuel);
  // Attribute the deadhead share of costs already in the business budget.
  const deadMileCost = totalMiles > 0
    ? deadMiles * (fuelCostPerMile + maintenanceRate)
    : 0;
  return finishCalculation({
    ...truck,
    miles, deadMiles, targetPct: inputs.dead_target_pct, grossRevenue,
    ownerDraw: inputs.owner_draw, carrierTotal, total, escrowContribution,
    cashBeforeDraw, cashAfterDraw, breakEvenRevenue, ownerTargetRevenue,
    cashAfterDrawPct: afterDraw.percent,
    cashAfterDrawPerMile: afterDraw.perMile,
    revenuePerMile: perMile(grossRevenue), costPerMile: perMile(total),
    cashPerMile: perMile(cashBeforeDraw), breakEvenRate: perMile(breakEvenRevenue),
    // Loaded-mile revenue must fund the full budget, including deadhead costs.
    ownerTargetRate: miles > 0 ? ownerTargetRevenue / miles : null, fuelCostPerMile,
    deadMileCost, deadPct: totalMiles > 0 ? deadMiles / totalMiles * 100 : null,
    weeklyRevenue: grossRevenue / MONTHLY_TO_WEEKLY,
    weeklyCost: total / MONTHLY_TO_WEEKLY,
    weeklyFuel: fuel / MONTHLY_TO_WEEKLY,
    weeklyCashBeforeDraw: cashBeforeDraw / MONTHLY_TO_WEEKLY,
    weeklyCashAfterDraw: cashAfterDraw / MONTHLY_TO_WEEKLY,
    annualGrossRevenue: grossRevenue * 12,
    annualTotal: total * 12,
    breakdown: [fuel, monthlyInsurance, equipmentFixed, annualMonthly,
      maintenance, carrierTotal, otherOps]
  });
}

function grossMileagePay(paidMiles, payRate) {
  return paidMiles * payRate;
}

function calculateCarrierCost(inputs) {
  const errors = validateInputs(inputs, CARRIER_FIELDS);
  if (Object.keys(errors).length) return { valid: false, errors };
  const truck = calculateTruckCosts(inputs);
  const grossWages = grossMileagePay(inputs.paid_miles, inputs.driver_pay_rate);
  const employerCosts = inputs.employer_costs;
  const driverCost = grossWages + employerCosts;
  const total = truck.baseCost + driverCost;
  const grossRevenue = inputs.revenue;
  const cashRemaining = grossRevenue - total;
  const cash = cashRatios(cashRemaining, grossRevenue, truck.totalMiles);
  return finishCalculation({
    ...truck,
    grossRevenue, grossWages, employerCosts, driverCost, total, cashRemaining,
    costPerMile: truck.totalMiles > 0 ? total / truck.totalMiles : null,
    cashRemainingPct: cash.percent,
    cashRemainingPerMile: cash.perMile
  });
}

function calculateCompanyDriver(inputs) {
  const errors = validateInputs(inputs, COMPANY_FIELDS);
  if (Object.keys(errors).length) return { valid: false, errors };
  const grossPay = grossMileagePay(inputs.company_miles, inputs.company_rate);
  return finishCalculation({
    grossPay,
    weeklyPay: grossPay / MONTHLY_TO_WEEKLY,
    annualPay: grossPay * 12,
    payPerMile: inputs.company_miles > 0 ? grossPay / inputs.company_miles : null
  });
}

function calculateLoadOffer(offer, budget) {
  const errors = validateInputs(offer, {
    grossOffer: 'Gross load offer', loadedMiles: 'Loaded miles', deadheadMiles: 'Deadhead miles'
  });
  if (offer.loadedMiles === 0) {
    errors.loadedMiles = 'Enter more than zero loaded miles for the load.';
  }
  if (!budget || !Number.isFinite(budget.totalMiles) || budget.totalMiles <= 0 ||
      !Number.isFinite(budget.costBeforeFee) || budget.costBeforeFee < 0 ||
      !Number.isFinite(budget.feeRate) || budget.feeRate < 0 || budget.feeRate >= 1) {
    errors.budget = 'Enter a valid monthly truck budget with business miles to check a load.';
  }
  if (Object.keys(errors).length) return { valid: false, errors };

  const tripMiles = offer.loadedMiles + offer.deadheadMiles;
  const tripCost = budget.costBeforeFee / budget.totalMiles * tripMiles;
  const carrierFee = offer.grossOffer * budget.feeRate;
  const estimatedProfit = offer.grossOffer - carrierFee - tripCost;
  const profit = cashRatios(estimatedProfit, offer.grossOffer, tripMiles);
  return finishCalculation({
    tripMiles, tripCost, carrierFee, estimatedProfit,
    minimumGrossOffer: tripCost / (1 - budget.feeRate),
    profitMargin: profit.percent,
    profitPerMile: profit.perMile
  });
}
