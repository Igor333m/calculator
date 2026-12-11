const BAR_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6'];

const CATS = [
  'Fuel & DEF',
  'Monthly Fixed Insurance',
  'Equipment / Filing / Parking',
  'Annual Costs (÷12)',
  'Maintenance & Tires',
  'Carrier Fee (% of gross)',
  'Additional Operating Costs'
];
const MONTHLY_TO_WEEKLY = 52 / 12;

const TRUCK_COST_FIELDS = {
  miles: 'Loaded miles', dead_miles: 'Deadhead miles',
  mpg: 'Truck MPG', fuel_price: 'Fuel price', def: 'DEF budget',
  trailer_interchange: 'Trailer interchange insurance',
  phys_damage: 'Truck physical damage insurance', cargo_ins: 'Cargo insurance',
  primary_liability: 'Primary liability insurance', trailer_phys: 'Trailer physical damage insurance',
  truck_pay: 'Truck payment', trailer_pay: 'Trailer payment',
  ifta_fee: 'IFTA filing service', parking: 'Parking', other_fixed: 'Other fixed costs',
  truck_reg: 'Truck registration', ucr: 'UCR registration', ifta_sticker: 'IFTA license and decals',
  hvut: 'HVUT', other_annual: 'Other annual fees',
  oil_rate: 'Oil and service reserve rate', tires_rate: 'Tire reserve rate', repairs_rate: 'Repair reserve rate',
  tolls: 'Tolls and scales', eld: 'ELD and technology', other_variable: 'Other operating costs'
};

const OWNER_COST_FIELDS = {
  ...TRUCK_COST_FIELDS,
  occ_accident: 'Occupational accident insurance', bobtail: 'Bobtail insurance',
  ntl: 'Non-trucking liability', dot_physical: 'DOT physical',
  carrier_pct: 'Carrier percentage', admin: 'Admin and bookkeeping'
};

const CARRIER_COST_FIELDS = {
  ...TRUCK_COST_FIELDS,
  admin: 'Allocated company overhead',
  paid_miles: 'Paid driver miles', driver_pay_rate: 'Driver pay per paid mile',
  employer_costs: 'Employer-paid costs', revenue_fee_pct: 'Revenue fee percentage'
};

const MONTHLY_REVENUE_FIELD = { revenue: 'Monthly gross freight revenue' };

const OWNER_FIELDS = {
  ...OWNER_COST_FIELDS,
  ...MONTHLY_REVENUE_FIELD,
  dead_target_pct: 'Deadhead target',
  escrow: 'Escrow contributions', owner_draw: 'Owner-draw target'
};

const CARRIER_FIELDS = { ...CARRIER_COST_FIELDS, ...MONTHLY_REVENUE_FIELD };

const COMPANY_FIELDS = {
  company_miles: 'Monthly business miles',
  company_rate: 'Pay rate'
};

const CALCULATOR_FIELDS = {
  owner: OWNER_FIELDS,
  carrier: CARRIER_FIELDS,
  company: COMPANY_FIELDS
};
