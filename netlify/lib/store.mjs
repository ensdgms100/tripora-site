import { getStore } from "@netlify/blobs";

// The local preview (server.js) puts its own in-memory store here.
export const store = () => globalThis.TRIPIVA_STORE || getStore({ name: "tripora-data", consistency: "strong" });
