// ===== DOMAIN TOGGLE FOR TESTING =====
// Set to "zoo" for Smart Zoo, or "hospital" for Smart Hospital
(globalThis as { domainName?: string }).domainName = "zoo";
// =====================================

const IP = "localhost:3000";
const LOCAL_IP = `http://${IP}`;

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_IP = IP;
export const SERVER_URL = LOCAL_IP;
