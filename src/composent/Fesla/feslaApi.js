import { API_BASE_URL } from '../../config/api.js';
import axios from "axios";

const api = `${API_BASE_URL}/tailoring-orders`;
const headers = (token) => ({ Authorization: `Bearer ${token}` });
export const loadTailoringOrders = async (token, signal) => (await axios.get(api, { headers: headers(token), signal })).data;
export const loadTailoringPhoto = async (order, token, signal, lineId) => (await axios.get(`${api}/${encodeURIComponent(order._id)}${lineId ? `/items/${encodeURIComponent(lineId)}` : ""}/photo`, { headers: headers(token), responseType: "blob", signal })).data;
export const addTailoringPayment = async (order, amount, requestId, token) => (await axios.post(`${api}/${encodeURIComponent(order._id)}/payments`, { amount, requestId, version: order.__v }, { headers: headers(token) })).data;
export const cancelTailoringOrder = async (order, token) => (await axios.post(`${api}/${encodeURIComponent(order._id)}/cancel`, { version: order.__v }, { headers: headers(token) })).data;
export const deliverTailoringOrder = async (order, token, options = {}) => (await axios.post(`${api}/${encodeURIComponent(order._id)}/deliver`, { ...options, version: order.__v }, { headers: headers(token) })).data;
export const saveTailoringOrder = async (input, selection, removeImage, token, order, requestId) => {
  const body = new FormData();
  const images = [];
  const payload = input.items ? { ...input, items: input.items.map(item => {
    const file = selection.find(entry => entry.lineId === item.lineId)?.selection?.file;
    return { ...item, ...(file ? { imageIndex: images.push(file) - 1 } : {}) };
  }) } : input;
  for (const [key, value] of Object.entries(payload)) body.append(key, ["sfifa", "items", "measurements", "adjustments"].includes(key) ? JSON.stringify(value) : value ?? "");
  for (const image of images) body.append("images", image);
  if (!input.items && selection?.file) body.append("image", selection.file);
  if (order) { body.append("version", String(order.__v)); body.append("removeImage", String(removeImage)); }
  else body.append("requestId", requestId);
  return (order ? await axios.put(`${api}/${encodeURIComponent(order._id)}`, body, { headers: headers(token) }) : await axios.post(api, body, { headers: headers(token) })).data;
};

export const loadTailoringTracking = async (token, signal) => (await axios.get(api + "/work-status", { headers: headers(token), signal })).data;

export const loadDjellabaCostSettings = async (token, signal, garmentType = "djellaba", pricingVersion = 3) => (await axios.get(api + "/cost-settings", { headers: headers(token), signal, params: { ...(garmentType !== "djellaba" ? { garment: garmentType } : {}), ...(garmentType !== "trousers" ? { pricingVersion } : {}) } })).data;
export const saveDjellabaCostSettings = async (rates, version, token, garmentType = "djellaba", fourFillePrice, fourFilleCostPrice) => (await axios.put(api + "/cost-settings", { rates, version, ...(fourFillePrice === undefined ? {} : { fourFillePrice }), ...(fourFilleCostPrice === undefined ? {} : { fourFilleCostPrice }) }, { headers: headers(token), params: { ...(garmentType !== "djellaba" ? { garment: garmentType } : {}), ...(garmentType !== "trousers" ? { pricingVersion: 3 } : {}) } })).data;

export const loadTailoringSfifaOptions = async (token, signal) => (await axios.get(api + "/sfifa-options", { headers: headers(token), signal })).data;

export const loadTailoringClients = async (token, signal) => (await axios.get(api + "/client-options", { headers: headers(token), signal })).data;
