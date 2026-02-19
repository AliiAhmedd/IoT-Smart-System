const LOCAL_IP = "http://10.45.1.20:3000";

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_URL = LOCAL_IP;
