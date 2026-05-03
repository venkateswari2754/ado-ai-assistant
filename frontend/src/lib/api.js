import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  headers: { "Content-Type": "application/json" },
});

export const uploadDocument = async (file) => {
  const form = new FormData();
  form.append("file", file);
  const res = await axios.post(`${API}/documents/upload`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};
