// js/api.js — simplified using Auth utility
const API_BASE_URL = 'http://localhost:5000/api';

const apiRequest = async (endpoint, options = {}) => {
  const url     = `${API_BASE_URL}${endpoint}`;
  const token   = window.Auth?.getToken() || localStorage.getItem('dsa_tracker_token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res  = await fetch(url, { headers, ...options });
    const data = await res.json();

    if (!res.ok) {
      const err     = new Error(data.message || 'Request failed');
      err.status    = res.status;
      err.data      = data;
      throw err;
    }
    return data;
  } catch (err) {
    if (err.name === 'TypeError') {
      throw new Error('Cannot connect to server. Is the backend running?');
    }
    throw err;
  }
};

const api = {
  get:    (ep)       => apiRequest(ep, { method: 'GET' }),
  post:   (ep, body) => apiRequest(ep, { method: 'POST',   body: JSON.stringify(body) }),
  put:    (ep, body) => apiRequest(ep, { method: 'PUT',    body: JSON.stringify(body) }),
  patch:  (ep, body) => apiRequest(ep, { method: 'PATCH',  body: JSON.stringify(body) }),
  delete: (ep)       => apiRequest(ep, { method: 'DELETE' }),
};

window.api = api;