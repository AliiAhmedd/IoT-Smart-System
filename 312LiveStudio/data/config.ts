const IP = "192.168.42.16:3000";
const LOCAL_IP = `http://${IP}`;

// For testing purposes only (until Eddie commits the domain button on the log-in page)
// "zoo" for Smart Zoo and "hospital" for Smart Hospital
(globalThis as { domainName?: string }).domainName = "zoo";

// const IP = "localhost:3000";
// const LOCAL_IP = `http://${IP}`;

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_IP = IP;
export const SERVER_URL = LOCAL_IP;
