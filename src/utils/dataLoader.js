// API-based data loader — replaces all CSV parsing with backend API calls

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : (window.location.hostname === 'localhost' ? 'http://localhost:5000/api' : '/api');

export const loadBatchData = async (batch) => {
  try {
    const res = await fetch(`${API_BASE}/dashboard/${batch}`);
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    const data = await res.json();
    return data;
  } catch (error) {
    console.error('Failed to load batch data from API:', error);
    return null;
  }
};
