<<<<<<< HEAD
const IP = "10.32.152.74:3000";
=======
// const IP = "172.20.10.2:3000";
const IP = "localhost:3000";
>>>>>>> b27289c66473acd35b1af24849fa5837d429fcdf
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
