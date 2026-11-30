import { API_BASE_URL } from '../../config/api.js';
import axios from "axios";

const api = `${API_BASE_URL}/sfifa-stock`;
const headers = token => ({ Authorization: `Bearer ${token}` });
export const loadSfifaInventoryReport = async (token, includeUnavailable, signal) => (await axios.get(api + "/report", { headers: headers(token), signal, params: { includeUnavailable: includeUnavailable ? "1" : "0" } })).data;
export const loadSfifaStock = async (token, signal) => (await axios.get(api, { headers: headers(token), signal })).data;
export const saveSfifaStock = async (input, token, requestId, stock) => {
  if (!stock) return (await axios.post(api, { ...input, requestId }, { headers: headers(token) })).data;
  const path = stock.isUnassigned ? `${api}/${encodeURIComponent(stock.parentId)}` : `${api}/${encodeURIComponent(stock.parentId)}/variants/${encodeURIComponent(stock._id)}`;
  return (await axios.put(path, { ...(stock.isUnassigned ? { quantity: input.quantity, code: input.code } : input), version: stock.__v }, { headers: headers(token) })).data;
};

const stockPath = stock => api + "/" + encodeURIComponent(stock.parentId) + (stock.isUnassigned ? "" : "/variants/" + encodeURIComponent(stock._id));
export const restockSfifaStock = async (stock, quantity, requestId, token) => (await axios.post(stockPath(stock) + "/restock", { quantity, requestId }, { headers: headers(token) })).data;
export const deleteSfifaStock = async (stock, token) => (await axios.delete(stockPath(stock), { data: { version: stock.__v }, headers: headers(token) })).data;

export const loadSfifaRestocks = async (stock, token, signal) => (await axios.get(stockPath(stock) + "/history", { headers: headers(token), signal })).data;

export const loadSfifaDetails = async (stock, token, signal) => (await axios.get(stockPath(stock) + "/details", { headers: headers(token), signal })).data;
