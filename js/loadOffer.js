function mountLoadOffer(section, isLeasedOn) {
  const feeLabel = isLeasedOn ? 'Carrier fee on this offer' : 'Revenue fee on this offer';
  const offerHelp = isLeasedOn
    ? 'Enter the offer before the carrier takes its share.'
    : 'Enter the full offer before percentage fees.';
  section.innerHTML = `
    <h2 class="section-head" id="load-offer-title">Check a load offer</h2>
    <div class="field-list field-list-grid-3 miles-revenue-grid">
      <div class="field">
        <label for="load-gross-offer">Gross all-in offer ($)</label>
        <div class="input-wrap"><span class="prefix">$</span><input type="number" id="load-gross-offer" min="0" step="0.01" required aria-describedby="load-gross-offer-help"></div>
        <p class="input-help" id="load-gross-offer-help">${offerHelp}</p>
      </div>
      <div class="field">
        <label for="load-loaded-miles">Loaded miles for this load</label>
        <div class="input-wrap"><input type="number" id="load-loaded-miles" min="0" required class="no-prefix"></div>
      </div>
      <div class="field">
        <label for="load-deadhead-miles">Deadhead miles for this load</label>
        <div class="input-wrap"><input type="number" id="load-deadhead-miles" value="0" min="0" class="no-prefix"></div>
      </div>
    </div>
    <div class="field-list">
      <p class="input-help" id="load-offer-status" role="status"></p>
      <div class="results-bar results-bar-three-cards">
        <div class="result-card">
          <div class="r-label">Allocated trip cost</div>
          <div class="r-value" id="load-trip-cost">—</div>
          <div class="r-sub">Your budgeted costs for loaded and deadhead miles</div>
          <div class="result-divider">
            <div class="r-sub">${feeLabel}</div>
            <div class="r-value r-value-sm" id="load-carrier-fee">—</div>
          </div>
        </div>
        <div class="result-card">
          <div class="r-label">Minimum gross offer</div>
          <div class="r-value" id="load-minimum-offer">—</div>
          <div class="r-sub">All-in pay needed to cover estimated costs</div>
        </div>
        <div class="result-card">
          <div class="r-label">Estimated load profit</div>
          <div class="r-value" id="load-estimated-profit">—</div>
          <div class="result-divider">
            <div class="r-sub">Estimated profit margin</div>
            <div class="r-value r-value-sm" id="load-profit-margin">—</div>
            <div class="r-sub">Estimated profit per business mile</div>
            <div class="r-value r-value-sm" id="load-profit-per-mile">—</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const grossOffer = document.getElementById('load-gross-offer');
  const loadedMiles = document.getElementById('load-loaded-miles');
  const status = document.getElementById('load-offer-status');
  let budget = null;

  function update() {
    const result = calculateLoadOffer({
      grossOffer: getNumericInputValue(grossOffer.id),
      loadedMiles: getNumericInputValue(loadedMiles.id),
      deadheadMiles: getNumericInputValue('load-deadhead-miles')
    }, budget);
    const missingInput = [grossOffer, loadedMiles].some(input => input.value === '' && !input.validity.badInput);
    const message = result.errors.budget ?? (missingInput
      ? 'Enter the gross offer and loaded miles to check the load.'
      : Object.values(result.errors)[0]);
    status.textContent = message ?? '';
    status.hidden = !message;

    setAmount('load-trip-cost', result.tripCost);
    setAmount('load-carrier-fee', result.carrierFee);
    setAmount('load-minimum-offer', roundUpTarget(result.minimumGrossOffer, 2));
    setAmount('load-estimated-profit', result.estimatedProfit, 2, true);
    setAmount('load-profit-margin', result.profitMargin, 1, true, formatPercent);
    setAmount('load-profit-per-mile', result.profitPerMile, 2, true);
  }

  section.addEventListener('input', update);
  return (monthlyBudget) => {
    budget = monthlyBudget;
    update();
  };
}
