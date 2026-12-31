"""Conservative, single-value money parsing shared by comparison and fee review."""
from decimal import Decimal
import re

CODES = r"AED|SAR|QAR|KWD|KD|OMR|BHD|MYR|JPY|KRW|USD|EUR|GBP|NPR|INR|SGD|RON"
PERIODS = {
    "monthly": r"monthly|per\s*month|/\s*month|मासिक|p\.m\.",
    "hourly": r"hourly|per\s*hour|/\s*hour",
    "weekly": r"weekly|per\s*week|/\s*week",
    "daily": r"daily|per\s*day|/\s*day",
    "annually": r"annually|yearly|per\s*year|/\s*year",
}


def currency_code(code):
    token = (code or "").strip().upper()
    return "KWD" if token == "KD" else token


def amount_terms(value, currency=None, frequency=None, *, salary=False):
    """Reject ranges, unknown units, and contradictions between reviewed fields."""
    raw = str(value).strip()
    units = set()
    if salary:
        for period, pattern in PERIODS.items():
            if re.search(pattern, raw, re.I):
                units.add(period)
                raw = re.sub(pattern, "", raw, flags=re.I)
            if frequency and re.fullmatch(pattern, frequency.strip(), re.I):
                units.add(period)
        if len(units) != 1 or (frequency and not any(re.fullmatch(p, frequency.strip(), re.I) for p in PERIODS.values())):
            return None
    tokens = re.fullmatch(rf"\s*({CODES})?\s*(\d{{1,3}}(?:,\d{{3}})+|\d{{1,12}})(\.\d{{1,2}})?\s*({CODES})?\s*", raw, re.I)
    if not tokens:
        return None
    prefix, digits, fraction, suffix = tokens.groups()
    codes = {currency_code(x) for x in (prefix, suffix, currency) if x}
    if len(codes) != 1 or not re.fullmatch(CODES, next(iter(codes))):
        return None
    return Decimal(digits.replace(",", "") + (fraction or "")), codes.pop(), next(iter(units), None)
