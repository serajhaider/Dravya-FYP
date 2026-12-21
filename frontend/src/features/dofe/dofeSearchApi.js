import { apiRequest } from '../../api/client';
import { normalizeNepaliDigits } from '../home/numberUtils';

export async function searchDofeByLot(lotNo) {
  const normalized = normalizeNepaliDigits(lotNo).trim();
  if (!normalized) {
    return [];
  }
  const res = await apiRequest(`/references?lot_no=${encodeURIComponent(normalized)}&limit=5`, {
    cache: 'no-store',
  });
  return res?.items || [];
}

export async function fetchDofeReferences(filters = {}, { signal } = {}) {
  const params = new URLSearchParams();
  if (filters.lot_no) params.set('lot_no', normalizeNepaliDigits(filters.lot_no).trim());
  if (filters.country) params.set('country', filters.country.trim());
  if (filters.skill) params.set('skill', filters.skill.trim());
  if (filters.company) params.set('company', filters.company.trim());
  if (filters.agency) params.set('agency', filters.agency.trim());
  if (filters.currency) params.set('currency', filters.currency.trim());
  params.set('page', String(filters.page || 1));
  params.set('page_size', String(filters.page_size || 12));

  return apiRequest(`/references?${params.toString()}`, { signal, cache: 'no-store' });
}
