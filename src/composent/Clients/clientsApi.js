import { API_BASE_URL } from '../../config/api.js';
import axios from "axios";

const api = `${API_BASE_URL}/clients`;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
export const loadClients = async (signal) => (await axios.get(api, { headers: headers(), signal })).data;
export const saveClient = async (client, id) => (id
  ? await axios.put(`${api}/${encodeURIComponent(id)}`, client, { headers: headers() })
  : await axios.post(api, client, { headers: headers() })).data;
