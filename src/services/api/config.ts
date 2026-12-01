const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL
export const API_BASE_URL = import.meta.env.DEV
  ? (import.meta.env.VITE_MASAR_PORTFOLIO_MODE === '1' ? 'http://localhost:5001/api/v1' : 'http://localhost:5000/api/v1')
  : configuredApiBaseUrl || '/api/v1'
