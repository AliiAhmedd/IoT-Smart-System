const IP = "192.168.42.17:3000";
const LOCAL_IP = `http://${IP}`;

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_IP = IP;
export const SERVER_URL = LOCAL_IP;
