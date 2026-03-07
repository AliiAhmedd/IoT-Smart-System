// const IP = "172.20.10.2:3000";
const IP = "10.32.46.118:3000";
const LOCAL_IP = `http://${IP}`;
// 172.20.10.2 - harvey phone hotspot
// For testing purposes only (until Eddie commits the domain button on the log-in page)
// "zoo" for Smart Zoo and "hospital" for Smart Hospital
(globalThis as { domainName?: string }).domainName = "zoo";

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_IP = IP;
export const SERVER_URL = LOCAL_IP;
