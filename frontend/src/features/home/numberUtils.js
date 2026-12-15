const NEPALI_DIGITS = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function normalizeNepaliDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[०-९]/g, (ch) => NEPALI_DIGITS[ch] ?? ch);
}

export function parsePositiveDecimal(raw) {
  const normalized = normalizeNepaliDigits(raw).replace(/,/g, '').trim();
  if (!normalized || !/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function compareSalaries({
  offerAmount,
  offerCurrency,
  offerPeriod,
  contractAmount,
  contractCurrency,
  contractPeriod,
}) {
  const offer = parsePositiveDecimal(offerAmount);
  const contract = parsePositiveDecimal(contractAmount);

  if (offer === null || contract === null) {
    return { status: 'incomplete', comparable: false };
  }

  if (offerCurrency !== contractCurrency) {
    return { status: 'currency_mismatch', comparable: false };
  }

  if (offerPeriod !== contractPeriod || offerPeriod === 'uncertain' || contractPeriod === 'uncertain') {
    return { status: 'period_mismatch', comparable: false };
  }

  const diffCents = Math.round(contract * 100) - Math.round(offer * 100);
  const absDiff = Math.abs(diffCents) / 100;

  if (diffCents < 0) {
    return { status: 'lower', comparable: true, difference: absDiff, currency: offerCurrency, period: offerPeriod };
  }
  if (diffCents > 0) {
    return { status: 'higher', comparable: true, difference: absDiff, currency: offerCurrency, period: offerPeriod };
  }
  return { status: 'equal', comparable: true, difference: 0, currency: offerCurrency, period: offerPeriod };
}

export function calculateExpenseTotals(entries) {
  const totalsCents = {};
  for (const item of entries || []) {
    const amount = parsePositiveDecimal(item.amount);
    if (amount === null || amount <= 0) continue;
    const currency = (item.currency || 'NPR').toUpperCase();
    totalsCents[currency] = (totalsCents[currency] || 0) + Math.round(amount * 100);
  }
  const result = {};
  for (const [currency, cents] of Object.entries(totalsCents)) {
    result[currency] = cents / 100;
  }
  return result;
}
