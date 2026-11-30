import { API_BASE_URL } from '../../config/api.js';
import axios from "axios";

const api = `${API_BASE_URL}/sales-documents`;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
export const loadSalesDocuments = async (signal) => (await axios.get(api, { headers: headers(), signal })).data;
export const saveSalesDocument = async (data) => (await axios.post(api, data, { headers: headers() })).data;
