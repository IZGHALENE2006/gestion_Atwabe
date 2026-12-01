// By default the API follows the computer hosting the frontend, on port 7000.
// VITE_API_URL overrides this when the backend uses a different host or port.
const apiHostname = globalThis.location?.hostname || '172.19.16.1';
const apiProtocol = globalThis.location?.protocol === 'https:' ? 'https:' : 'http:';
export const API_BASE_URL = (
  import.meta.env?.VITE_API_URL || apiProtocol + '//' + apiHostname + ':7000'
).replace(/\/+$/, '');
