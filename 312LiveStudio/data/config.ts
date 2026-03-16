const IP = "10.50.27.102:3000";
//const IP = "10.32.41.98:3000";
const LOCAL_IP = `http://${IP}`;
// 172.20.10.2 - harvey phone hotspot

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_IP = IP;
export const SERVER_URL = LOCAL_IP;
