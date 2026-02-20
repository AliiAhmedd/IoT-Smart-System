const LOCAL_IP = "http://10.32.34.43:3000";

if (!LOCAL_IP) {
  throw new Error("IP URL not defined");
}

export const SERVER_URL = LOCAL_IP;
