// uuid uses crypto.getRandomValues when native randomUUID is unavailable on
// HTTP pages in the local network. Both paths produce standard UUID v4 IDs.
export { v4 as createRequestId } from 'uuid';
