import { apiRequest } from '../../api/client';

export async function searchDofeByLot(lotNo) {
  const trimmed = (lotNo || '').trim();
  if (!trimmed) {
    return [];
  }
  const res = await apiRequest(`/references?lot_no=${encodeURIComponent(trimmed)}&limit=5`);
  return res?.items || [];
}
