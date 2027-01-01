import {
  activateEmployee,
  createEmployee,
  deactivateEmployee,
  getEmployeeById,
  listEmployees,
  listEmployeeOptions,
  resetEmployeePassword,
  updateEmployee,
} from '../services/employee.service.js';

export async function create(req, res) {
  const data = await createEmployee(req.validated.body);
  res.status(201).json({ success: true, data });
}

export async function list(req, res) {
  const data = await listEmployees(req.validated.query);
  res.json({ success: true, data });
}

export async function getById(req, res) {
  const employee = await getEmployeeById(req.validated.params.id);
  res.json({ success: true, data: { employee } });
}

export async function update(req, res) {
  const employee = await updateEmployee(req.validated.params.id, req.validated.body);
  res.json({ success: true, data: { employee } });
}

export async function deactivate(req, res) {
  const data = await deactivateEmployee(req.validated.params.id);
  res.json({ success: true, data });
}

export async function activate(req, res) {
  const employee = await activateEmployee(req.validated.params.id);
  res.json({ success: true, data: { employee } });
}

export async function resetPassword(req, res) {
  const data = await resetEmployeePassword(req.validated.params.id);
  res.json({ success: true, data });
}

export async function options(_req, res) {
  res.json({ success: true, data: await listEmployeeOptions() });
}
