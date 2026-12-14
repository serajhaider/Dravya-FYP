import { apiRequest } from '../../api/client';

export async function fetchWorkerDashboard() {
  return apiRequest('/dashboard');
}
