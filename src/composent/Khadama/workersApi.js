import { API_BASE_URL } from '../../config/api.js';
import axios from "axios";

const api = `${API_BASE_URL}/tailoring-workers`;
const headers = token => ({ Authorization: `Bearer ${token}` });
export const loadTailoringWorkers = async (token, signal) => (await axios.get(api, { headers: headers(token), signal })).data;
export const deleteTailoringWorker = async (token, worker) => (await axios.delete(`${api}/${encodeURIComponent(worker._id)}`, { data: { version: worker.__v }, headers: headers(token) })).data;
export const saveTailoringWorker = async (input, token, requestId, worker) => (worker
  ? await axios.put(`${api}/${encodeURIComponent(worker._id)}`, { ...input, version: worker.__v }, { headers: headers(token) })
  : await axios.post(api, { ...input, requestId }, { headers: headers(token) })).data;
export const loadWorkerWork = async (token, workerId, category, signal) => (await axios.get(`${api}/${encodeURIComponent(workerId)}/work`, { params: { category }, headers: headers(token), signal })).data;
export const loadWorkerOrderOptions = async (token, workerId, category, signal, garmentType) => (await axios.get(`${api}/${encodeURIComponent(workerId)}/work/orders`, { params: { category, ...(garmentType ? { garmentType } : {}) }, headers: headers(token), signal })).data;
export const assignWorkerWork = async (token, workerId, input, requestId) => (await axios.post(`${api}/${encodeURIComponent(workerId)}/work`, { ...input, requestId }, { headers: headers(token) })).data;
export const updateWorkerWork = async (token, workerId, work, input, requestId) => (await axios.put(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}`, { ...input, requestId, version: work.__v }, { headers: headers(token) })).data;
export const completeWorkerWork = async (token, workerId, work, quantity, requestId, lineIds, colorIds, aqadColors, completionWage) => (await axios.post(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}/completions`, { quantity, requestId, version: work.__v, ...(lineIds ? { lineIds } : {}), ...(colorIds ? { colorIds } : {}), ...(aqadColors ? { aqadColors } : {}), ...(completionWage !== undefined ? { completionWage } : {}) }, { headers: headers(token) })).data;
export const increaseWorkerWork = async (token, workerId, work, input, requestId) => (await axios.post(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}/increases`, { ...input, requestId, version: work.__v }, { headers: headers(token) })).data;
export const deleteWorkerWork = async (token, workerId, work, requestId) => (await axios.delete(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}`, { data: { version: work.__v, requestId }, headers: headers(token) })).data;
export const loadWorkerFabricOptions = async (token, workerId, signal) => (await axios.get(`${api}/${encodeURIComponent(workerId)}/work/fabric-options`, { headers: headers(token), signal })).data;
export const loadWorkerMaterialOptions = async (token, workerId, signal) => (await axios.get(`${api}/${encodeURIComponent(workerId)}/work/material-options`, { headers: headers(token), signal })).data;
export const cancelWorkerWork = async (token, workerId, work, requestId) => (await axios.post(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}/cancel`, { version: work.__v, requestId }, { headers: headers(token) })).data;
export const resumeWorkerWorkMaterials = async (token, workerId, work) => (await axios.post(`${api}/${encodeURIComponent(workerId)}/work/${encodeURIComponent(work._id)}/${work.editPending ? 'edit/resume' : 'materials/resume'}`, {}, { headers: headers(token) })).data;

export async function loadWorkerPayroll(token, workerId, signal) {
  return (await axios.get(api + "/" + workerId + "/payroll", { headers: headers(token), signal })).data;
}
export async function saveWorkerPayment(token, workerId, input, requestId) {
  return (await axios.post(api + "/" + workerId + "/payments", { ...input, requestId }, { headers: headers(token) })).data;
}

export const loadWorkerShopOptions = async (token, workerId, category, garmentType, signal) => (await axios.get(api + '/' + encodeURIComponent(workerId) + '/work/shop-options', { params: { category, garmentType }, headers: headers(token), signal })).data;
