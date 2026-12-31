import { getAdminDashboardSummary } from '../services/dashboard.service.js';

export async function getSummary(_req, res) {
  const data = await getAdminDashboardSummary();
  res.json({ success: true, data });
}
