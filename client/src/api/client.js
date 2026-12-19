import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export const api = axios.create({
  baseURL: API_BASE,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("codehire_v2_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const activeDept = localStorage.getItem("codehire_v2_dept");
  if (activeDept) {
    config.headers["x-department"] = activeDept;
  }
  return config;
});

export default api;
