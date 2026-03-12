"use strict";
const express = require("express");
const cors = require("cors");
const {
  initializeDatabase,
  executeQuery,
  executeStatement,
  clearAllData,
} = require("./db/db");
const fs = require("fs");
const https = require("https");
const WebSocket = require("ws");
const {
  MapDAO,
  WardDAO,
  StaffDAO,
  VisitorDAO,
  AppointmentDAO,
  WaitingListDAO,
  LocationDAO,
  AnalyticsDAO,
  SettingsDAO,
  TelegramSettingsDAO,
  WorkingHoursDAO,
  BranchDAO,
  PicoSensorDAO,
  AnimalTypeDAO,
  AlertLogDAO,
} = require("./db/dao");

const sensorInfoStore = new Map();
const temperatureAlertState = new Map();

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_IDS_ENV = {
  admin: process.env.ADMIN_CHAT_ID || null,
  staff: process.env.STAFF_CHAT_ID || null,
};
let telegramChatIds = {
  admin: null,
  staff: null,
};

function getRoleChatId(role) {
  return telegramChatIds[role] || TELEGRAM_CHAT_IDS_ENV[role] || null;
}

function sendTelegramMessage(chatId, text) {
  if (!TELEGRAM_BOT_TOKEN) {
    console.warn("[Telegram] Missing TELEGRAM_BOT_TOKEN. Skipping send.");
    return Promise.resolve(false);
  }
  if (!chatId) {
    console.warn("[Telegram] Missing chatId. Skipping send.");
    return Promise.resolve(false);
  }

  const postData = new URLSearchParams({
    chat_id: chatId,
    text,
  }).toString();

  const options = {
    hostname: "api.telegram.org",
    port: 443,
    path: `/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(postData),
    },
  };

  return new Promise((resolve) => {
    const req = https.request(options, (res) => {
      let raw = "";
      res.on("data", (chunk) => {
        raw += chunk;
      });
      res.on("end", () => {
        let parsed = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch (error) {
          parsed = null;
        }
        const ok = res.statusCode >= 200 && res.statusCode < 300;
        resolve(ok);
      });
    });
    req.on("error", (err) => {
      console.error("[Telegram] Send failed:", err.message);
      resolve(false);
    });
    req.write(postData);
    req.end();
  });
}

function notifyRoles(roles, text) {
  const chatIds = Array.from(
    new Set(
      roles
        .map((role) => getRoleChatId(role))
        .filter((chatId) => Boolean(chatId)),
    ),
  );
  if (chatIds.length === 0) {
    console.warn("[Telegram] No chat IDs configured for roles:", roles);
    return Promise.resolve([]);
  }
  return Promise.all(
    chatIds.map((chatId) => sendTelegramMessage(chatId, text)),
  );
}

async function loadTelegramSettings() {
  try {
    const settings = await TelegramSettingsDAO.getSettings();
    telegramChatIds = {
      admin: settings.adminChatId || null,
      staff: settings.staffChatId || null,
    };
  } catch (error) {
    console.error("[Telegram] Failed to load settings:", error.message);
  }
}

function notifyAlarmTelegram(roomID, roomName) {
  const text = `ALARM: ${roomName || "Room"} (${roomID}) triggered.`;
  return notifyRoles(["admin", "staff"], text);
}

function notifyTemperatureTelegram(payload) {
  const text = `TEMP ${String(
    payload.status || "",
  ).toUpperCase()}: ${payload.roomName || "Room"} ${payload.temperature}C (safe ${payload.minSafeTemperature}-${payload.maxSafeTemperature}C).`;
  return notifyRoles(["staff"], text);
}

function notifyStaffUpdateTelegram(message) {
  return notifyRoles(["admin"], message);
}

function notifyAppointmentTelegram(message) {
  return notifyRoles(["staff"], message);
}

function notifyThresholdAlertTelegram(occupancyBreaches, temperatureBreaches) {
  if (!occupancyBreaches.length && !temperatureBreaches.length) return;
  const occupancyText = occupancyBreaches.length
    ? `Occupancy breaches: ${occupancyBreaches
        .slice(0, 3)
        .map((b) => `${b.roomName} (${b.occupancyPercent}%)`)
        .join(", ")}${occupancyBreaches.length > 3 ? "…" : ""}`
    : null;
  const temperatureText = temperatureBreaches.length
    ? `Temperature breaches: ${temperatureBreaches
        .slice(0, 3)
        .map((b) => `${b.roomName} (${b.temperature}C)`)
        .join(", ")}${temperatureBreaches.length > 3 ? "…" : ""}`
    : null;
  const message = `THRESHOLD ALERTS${occupancyText ? `\n${occupancyText}` : ""}${
    temperatureText ? `\n${temperatureText}` : ""
  }`;
  notifyRoles(["admin"], message).catch(() => {});
}

function notifyEmergencyTelegram(event) {
  const scopeText =
    event.scope === "branch"
      ? `Branch: ${event.branchName || "Unknown"}`
      : "All branches";
  const roomText = event.roomId ? `Room: ${event.roomId}` : null;
  const actionText = event.action ? `Action: ${event.action}` : null;
  const message = `EMERGENCY ${event.code}\n${event.meaning}\n${event.description}${
    actionText ? `\n${actionText}` : ""
  }\n${scopeText}${roomText ? ` • ${roomText}` : ""}`;
  notifyRoles(["admin", "staff"], message).catch(() => {});
}

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

const WAITING_AREA_NAME = "Waiting Area";
const batteryAlertState = new Map();
// key: sensorID
// value: true (low) or false (normal)

initializeDatabase()
  .then(() => loadTelegramSettings())
  .catch((error) => {
    console.error("Database initialization failed:", error);
  });
console.log("WEB SERVER FILE LOADED");

function formatSqliteDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function getBucketConfig(days, bucket, range) {
  const safeDays = Math.min(Math.max(Number(days) || 1, 1), 90);
  const bucketType = bucket === "hour" ? "hour" : "day";
  const bucketCount = bucketType === "hour" ? safeDays * 24 : safeDays;
  const step = bucketType === "hour" ? "+1 hour" : "+1 day";
  const start = new Date();

  if (bucketType === "hour") {
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() - (bucketCount - 1));
  } else if (range === "7d") {
    const dayOfWeek = (start.getDay() + 6) % 7; // Monday=0
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - dayOfWeek);
  } else if (range === "1m") {
    start.setHours(0, 0, 0, 0);
    start.setDate(1);
  } else {
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (bucketCount - 1));
  }

  return {
    days: safeDays,
    bucket: bucketType,
    bucketCount,
    step,
    startIso: formatSqliteDate(start),
  };
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function randomInt(min, max) {
  return Math.floor(randomBetween(min, max + 1));
}

//const hostname = "127.0.0.1";
// going to test for mobile running on 0.0.0.0

/// Find Closest Staff / Map Func

// convert from the set to find the x,y vals.
function cellToXY(cell, cols) {
  return {
    x: cell % cols,
    y: Math.floor(cell / cols),
  };
}
/// distance in between rooms
function roomDistance(roomA, roomB, cols) {
  let min = Infinity;

  for (const cellA of roomA.position) {
    const { x: ax, y: ay } = cellToXY(cellA, cols);

    for (const cellB of roomB.position) {
      const { x: bx, y: by } = cellToXY(cellB, cols);

      const d = Math.abs(ax - bx) + Math.abs(ay - by); // Manhattan
      if (d < min) min = d;
    }
  }

  return min;
}

async function getClosestStaffToAlarm(roomID) {
  const map = await MapDAO.getMapById(1); // must include cols
  if (!map) return [];
  const cols = map.columns;

  // the RoomDAO is not defined
  const alarmRoom = await WardDAO.getWardById(roomID);
  if (!alarmRoom) return [];

  const staff = await StaffDAO.getAllStaff();
  const activeStaff = staff.filter((s) => s.currentRoomID != null); // in a room / active

  const roomIDs = [...new Set(activeStaff.map((s) => s.currentRoomID))]; // unique room ids
  const rooms = await Promise.all(roomIDs.map((id) => WardDAO.getWardById(id)));

  //const rooms = await WardDAO.getRoomsByIds(roomIDs);

  const roomMap = new Map();
  rooms.forEach((r) => roomMap.set(r.roomID, r));

  const ranked = [];

  for (const s of activeStaff) {
    const staffRoom = roomMap.get(s.currentRoomID);
    if (!staffRoom) continue;

    const dist = roomDistance(alarmRoom, staffRoom, cols);

    ranked.push({
      staffID: s.staffID,
      name: s.name,
      staffType: s.staffType,
      currentRoomID: s.currentRoomID,
      distance: dist,
    });
  }

  return ranked.sort((a, b) => a.distance - b.distance).slice(0, 3);
}

/// Websocket Setup
const hostname = "0.0.0.0";
const port = 3000;
const server = app.listen(port, hostname, () => {
  console.log(`Server running at http://${hostname}:${port}/`);
});

// Export app for testing
module.exports = app;
/* const server = https.createServer(
  {
    key:fs.readFileSync("./certs/privkey.pem"),
    cert:fs.readFileAsync("./certs/fullchain.pem"),
  },app
) */
const wss = new WebSocket.Server({ noServer: true });
wss.on("connection", (ws) => {
  console.log("New WebSocket Connection Established");
  ws.on("error", console.error);

  ws.on("message", function message(data) {
    console.log("received: %s", data);
  });

  ws.send(JSON.stringify({ message: "Something" }));
});

async function broadcastAlarm(roomID, roomName) {
  console.log("Broadcasting ALARM to all clients on room:", roomID);
  try {
    await AlertLogDAO.logAlert({
      type: "ALARM", // change to alertType if error.
      status: "triggered",
      code: "Patient ALARM",
      meaning: "Patient alarm triggered",
      description: `Alarm triggered in ${roomName || "room"} (${roomID})`,
      roomID: Number(roomID) || null,
      roomName: roomName || null,
    });
  } catch (error) {
    console.error("Failed to persist ALARM log:", error);
  }
  //const closestStaff = await getClosestStaffToAlarm(roomID);
  /// DEMO with closest Staff
  const DEBUGcloestStaff = [
    {
      staffID: 1,
      name: "Matthew Smith",
      currentRoomID: 6,
      staffType: "Nurse",
      distance: 2,
    },
    {
      staffID: 2,
      name: "Millie Rol",
      currentRoomID: 4,
      staffType: "Nurse",
      distance: 3,
    },
    {
      staffID: 3,
      name: "Chris Ross",
      currentRoomID: 4,
      staffType: "Nurse",
      distance: 1,
    },
  ]; // DEBUG
  const closestStaff = DEBUGcloestStaff;
  console.log("Closest Staff to Alarm: ", closestStaff);
  console.log("Total Clients Connected: ", wss.clients.size);
  wss.clients.forEach(function each(client) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(
        JSON.stringify({
          type: "ALARM",
          roomID,
          roomName,
          closestStaff: closestStaff,
        }),
      );
      console.log("Sent ALARM to clients on room:", roomID);
    }
  });
  notifyAlarmTelegram(roomID, roomName).catch(() => {});
}

async function broadcastStaffInOut(staffID, roomID, action) {
  wss.clients.forEach(function each(client) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(
        JSON.stringify({ type: "STAFF_IN_OUT", staffID, roomID, action }),
      );
    }
  });

  try {
    const staff = await StaffDAO.getStaffById(staffID);
    const staffName = staff?.name || `Staff ${staffID}`;
    const roomText = roomID ? ` room ${roomID}` : "";
    const message = `STAFF ${action}: ${staffName}${roomText}`;
    await notifyStaffUpdateTelegram(message);
  } catch (error) {
    console.error("[Telegram] Staff update lookup failed:", error.message);
  }
}

function broadcastTemperatureAlert(payload) {
  wss.clients.forEach(function each(client) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  });
}

async function getRoomAnimalRange(roomID) {
  return await AnimalTypeDAO.getAnimalRangeForRoom(roomID);
}

async function checkAndBroadcastTemperatureAlert(roomID, temperature) {
  const room = await getRoomAnimalRange(roomID);
  if (!room || !room.animalTypeId) return;

  const min = Number(room.minSafeTemperature);
  const max = Number(room.maxSafeTemperature);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return;

  const numericTemp = Number(temperature);
  if (!Number.isFinite(numericTemp)) return;

  const breached = numericTemp < min || numericTemp > max;
  const previousState = temperatureAlertState.get(roomID);

  if (!previousState) {
    temperatureAlertState.set(roomID, {
      breached,
      lastTemp: numericTemp,
      lastTransitionAt: new Date().toISOString(),
    });

    if (!breached) return;
  } else {
    if (previousState.breached === breached) {
      temperatureAlertState.set(roomID, {
        ...previousState,
        lastTemp: numericTemp,
      });
      return;
    }

    temperatureAlertState.set(roomID, {
      breached,
      lastTemp: numericTemp,
      lastTransitionAt: new Date().toISOString(),
    });
  }

  broadcastTemperatureAlert({
    type: "TEMPERATURE_ALERT",
    status: breached ? "breach" : "recovered",
    roomID: Number(room.roomID),
    roomName: room.roomName,
    animalTypeId: Number(room.animalTypeId),
    animalName: room.animalName,
    temperature: numericTemp,
    minSafeTemperature: min,
    maxSafeTemperature: max,
    timestamp: new Date().toISOString(),
  });
  notifyTemperatureTelegram({
    status: breached ? "breach" : "recovered",
    roomID: Number(room.roomID),
    roomName: room.roomName,
    temperature: numericTemp,
    minSafeTemperature: min,
    maxSafeTemperature: max,
  }).catch(() => {});

  try {
    await AlertLogDAO.logAlert({
      type: "TEMPERATURE_ALERT",
      status: breached ? "breach" : "recovered",
      code: breached ? "Temperature Alert" : "Temperature Recovered",
      meaning: breached
        ? "Room temperature outside safe animal range"
        : "Room temperature back in safe animal range",
      description: `${room.roomName || "Room"} (${room.roomID}) - ${room.animalName || "Animal"}: ${numericTemp}C (safe ${min}C to ${max}C)`,
      roomID: Number(room.roomID) || null,
      roomName: room.roomName || null,
    });
  } catch (error) {
    console.error("Failed to persist TEMPERATURE_ALERT log:", error);
  }
}

async function broadcastRoomOccupancyUpdate(roomID) {
  try {
    console.log(`[BROADCAST] Starting occupancy broadcast for room ${roomID}`);
    const roomInfo = await executeQuery(
      `SELECT roomID, roomName, maxOccupancy, currentOccupancy FROM room WHERE roomID = ?`,
      [roomID],
    );
    console.log(`[BROADCAST] Room info fetched:`, roomInfo);

    if (roomInfo && roomInfo.length > 0) {
      const room = roomInfo[0];
      console.log(
        `[BROADCAST] Broadcasting room occupancy update for room ${roomID}:`,
        room,
      );

      const messageToSend = {
        type: "ROOM_OCCUPANCY_UPDATE",
        roomID: room.roomID,
        roomName: room.roomName,
        currentOccupancy: room.currentOccupancy,
        maxOccupancy: room.maxOccupancy,
      };
      console.log(
        `[BROADCAST] Message to send:`,
        JSON.stringify(messageToSend),
      );

      let clientCount = 0;
      wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify(messageToSend));
          clientCount++;
        }
      });
      console.log(`[BROADCAST] Sent to ${clientCount} connected clients`);
    } else {
      console.log(`[BROADCAST] No room found with ID ${roomID}`);
    }
  } catch (error) {
    console.error(
      `[BROADCAST] Error broadcasting room occupancy update for room ${roomID}:`,
      error,
    );
  }
}

wss.on("error", console.error);

server.on("upgrade", (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req);
  });
});

async function broadcastWebSocketMsg(message) {
  console.log("broadcasting message to all clients: ", message);
  wss.clients.forEach(function each(client) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  });
}
// ------------------------
// API Endpoints
// ------------------------
async function logAlarmToDB(
  type,
  status,
  code,
  meaning,
  description,
  roomID,
  roomName,
) {
  try {
    await AlertLogDAO.logAlert({
      type: type, // change to alertType if error.
      status: status,
      code: code,
      meaning: meaning,
      description: description,
      roomID: Number(roomID) || null,
      roomName: roomName || null,
    });
  } catch (error) {
    console.error("Failed to persist ALARM log:", error);
  }
}
// Animal Tracking - Escaped
app.post("/tracking/animal/escaped", async (req, res) => {
  try {
    const { currRoomID, assignedRoomID } = req.body || {};
    if (currRoomID === undefined || assignedRoomID === undefined) {
      return res
        .status(400)
        .json({ error: "currRoomID and assignedRoomID are required" });
    }
    if (currRoomID === assignedRoomID) {
      return res
        .status(400)
        .json({ error: "currRoomID and assignedRoomID cannot be the same" });
    }
    if (currRoomID != assignedRoomID) {
      console.log(
        "Animal Escaped from Room ID: ",
        currRoomID,
        " Assigned to Room ID: ",
        assignedRoomID,
      );
      // Fetch the Animal Type from assigned Room ID
      const result = await AnimalTypeDAO.getAnimalTypeByRoomID(assignedRoomID);
      if (result.length === 0) {
        console.log("No animal found for this room");
        return;
      }
      const { assignedRoomName, animalID, animalName } = result[0];
      console.log(
        "Animal Type for assigned room:",
        animalName,
        " in Room: ",
        assignedRoomName,
      );
      const currRes = await WardDAO.getWardById(currRoomID); // get currentRoomName
      const currRoomName = currRes ? currRes.roomName : "Unknown Room";
      console.log("Current Room Name: ", currRoomName);
      // Broadcast escape event with animal type & current Room to Websocket.
      const closestStaff = await getClosestStaffToAlarm(currRoomID); // fetch closest staff to new room
      const messageToSend = {
        type: "ANIMAL_ESCAPED",
        currRoomID: currRoomID,
        assignedRoomID: assignedRoomID,
        animalType: animalName, // e.g. Elephant
        currentRoomName: currRoomName,
        closestStaff: closestStaff ? closestStaff : [], // Include closest staff if available
        //assignedRoomName: assignedRoomName
      };
      // LOG alarm to DB
      logAlarmToDB(
        "ANIMAL_ESCAPED",
        "triggered",
        "ANIMAL_ESCAPED",
        "Animal escaped",
        `Animal ${animalName} escaped from room ${assignedRoomID} to room ${currRoomID}`,
        currRoomID,
        currRoomName,
      );
      broadcastWebSocketMsg(messageToSend);
    }
  } catch (error) {
    console.error("Error handling animal escape:", error);
    res.status(500).json({ error: "Failed to handle animal escape" });
  }
});

//clear database
app.post("/clear-database", async (req, res) => {
  try {
    // this clears all the data after sign in
    console.log("clearing the dtaabase");
    // await clearAllData();
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false });
  }
});
// Debug / Test
app.get("/api/debug/wards", async (req, res) => {
  try {
    const wards = await WardDAO.debugGetAllWards();
    res.json(wards);
  } catch (error) {
    res.status(500).json({ error: "Failed to load wards for debug" });
  }
});
/* app.get("/api/animalTypes/RemoveType",async(req,res)=>{
  try {
    const result = await executeStatement("DELETE FROM animal_types WHERE name = ?", ["Toby Merrick"]);
    res.json({
      success: true,
      deleted: result.changes || 0,
    });
  } catch (error) {
    console.error("Error deleting animal type:", error);
    res.status(500).json({ error: "Failed to delete animal type" });
  }
}); */
app.get("/api/debug/testEscapedAnimal", async (req, res) => {
  try {
    const DEBUGcloestStaff = [
      {
        staffID: 1,
        name: "Matthew Smith",
        currentRoomID: 6,
        staffType: "Nurse",
        distance: 2,
      },
      {
        staffID: 2,
        name: "Millie Rol",
        currentRoomID: 4,
        staffType: "Nurse",
        distance: 3,
      },
      {
        staffID: 3,
        name: "Chris Ross",
        currentRoomID: 4,
        staffType: "Nurse",
        distance: 1,
      },
    ]; // DEBUG
    // used for debug testing
    const messageToSend = {
      type: "ANIMAL_ESCAPED",
      currRoomID: 23,
      assignedRoomID: 12,
      animalType: "Tiger", // e.g. Elephant
      roomName: "Tiger Enclosure",
      closestStaff: DEBUGcloestStaff, // Include closest staff if available
    };
    console.log(
      "Testing Animal Escaped Broadcast with message: ",
      messageToSend,
    );
    broadcastWebSocketMsg(messageToSend);
    res.status(200).json({ message: "Test animal escape broadcast sent" });
  } catch (error) {
    console.error("Error in testEscapedAnimal endpoint:", error);
    res.status(500).json({ error: "Failed to test escaped animal" });
  }
});
app.post("/api/debug/seed-test-rooms", async (req, res) => {
  try {
    const { branchName, roomsCount } = req.body || {};
    const count = Math.min(Math.max(Number(roomsCount) || 4, 1), 10);

    let mapDetails = null;
    if (branchName) {
      mapDetails = await MapDAO.getLatestMapByBranch(branchName);
    }
    if (!mapDetails) {
      const maps = await MapDAO.getAllMaps();
      mapDetails = maps.length ? maps[0] : null;
    }
    if (!mapDetails) {
      return res.status(400).json({ error: "No map found to attach rooms." });
    }

    const randomInt = (min, max) =>
      Math.floor(Math.random() * (max - min + 1)) + min;
    const createdRooms = [];
    const createdVisitors = [];
    const createdLogs = [];
    const seedPrefix = `TEST_ROOM_${Date.now()}`;

    for (let i = 1; i <= count; i += 1) {
      const maxOccupancy = randomInt(4, 10);
      const currentOccupancy = randomInt(0, maxOccupancy);
      const numberOfNurses = randomInt(1, 3);
      const room = await WardDAO.createWard({
        mapID: mapDetails.mapID,
        roomName: `${seedPrefix}_${i}`,
        position: JSON.stringify([]),
        maxOccupancy,
        currentOccupancy,
        numberOfNurses,
      });
      createdRooms.push(room);

      for (let j = 1; j <= currentOccupancy; j += 1) {
        const visitorName = `TEST_VISITOR_${room.roomID}_${j}`;
        const visitor = await VisitorDAO.createVisitor({
          name: visitorName,
          currentRoomID: room.roomID,
        });
        createdVisitors.push(visitor);

        const daysAgo = randomInt(0, 13);
        const minutesAgo = randomInt(0, 23 * 60);
        const checkInTime = new Date();
        checkInTime.setDate(checkInTime.getDate() - daysAgo);
        checkInTime.setMinutes(checkInTime.getMinutes() - minutesAgo);
        const duration = randomInt(20, 120);
        const checkOutTime = new Date(checkInTime.getTime() + duration * 60000);

        await VisitorDAO.insertVisitorLog({
          externalId: `test-${visitorName}`,
          visitorID: visitor.visitorID,
          name: visitorName,
          phoneNumber: `07${randomInt(100000000, 999999999)}`,
          roomID: room.roomID,
          checkInTime,
          checkOutTime,
          duration,
        });
        createdLogs.push(visitorName);
      }
    }

    res.json({
      success: true,
      mapID: mapDetails.mapID,
      roomsCreated: createdRooms.length,
      visitorsCreated: createdVisitors.length,
      logsCreated: createdLogs.length,
      roomPrefix: seedPrefix,
    });
  } catch (error) {
    console.error("Error seeding test rooms:", error);
    res.status(500).json({ error: "Failed to seed test rooms" });
  }
});

app.post("/api/debug/clear-test-rooms", async (req, res) => {
  try {
    const logsResult = await executeStatement(
      "DELETE FROM visitor_logs WHERE visitorName LIKE 'TEST_VISITOR_%' OR name LIKE 'TEST_VISITOR_%'",
    );
    const visitorsResult = await executeStatement(
      "DELETE FROM visitors WHERE name LIKE 'TEST_VISITOR_%'",
    );
    const roomsResult = await executeStatement(
      "DELETE FROM room WHERE roomName LIKE 'TEST_ROOM_%'",
    );
    res.json({
      success: true,
      logsDeleted: logsResult.changes || 0,
      visitorsDeleted: visitorsResult.changes || 0,
      roomsDeleted: roomsResult.changes || 0,
    });
  } catch (error) {
    console.error("Error clearing test rooms:", error);
    res.status(500).json({ error: "Failed to clear test rooms" });
  }
});

app.post("/api/debug/seed-demo-analytics", async (req, res) => {
  try {
    const days = Math.min(Math.max(Number(req.body?.days) || 30, 7), 90);
    const rooms = await executeQuery(
      `SELECT roomID, roomName, maxOccupancy FROM room ORDER BY roomID`,
    );
    if (!rooms.length) {
      return res.status(400).json({ error: "No rooms found to seed." });
    }

    const now = new Date();
    const results = {
      temperatureLogs: 0,
      picoLogs: 0,
      visitorLogs: 0,
    };

    for (let dayOffset = days - 1; dayOffset >= 0; dayOffset -= 1) {
      const day = new Date(now);
      day.setDate(now.getDate() - dayOffset);
      day.setHours(12, 0, 0, 0);

      for (const room of rooms) {
        const baseTemp = 20 + (room.roomID % 5);
        const temp = Number((baseTemp + randomBetween(-2, 3)).toFixed(1));
        await executeStatement(
          `INSERT INTO temperature_logs (roomID, temperature, createdAt)
           VALUES (?, ?, ?)`,
          [room.roomID, temp, day.toISOString()],
        );
        results.temperatureLogs += 1;

        await executeStatement(
          `INSERT INTO pico_sensor_logs
            (roomID, humidity, pressure, soundLevel, lightR, lightG, lightB, lightC, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            room.roomID,
            Number(randomBetween(35, 65).toFixed(1)),
            Number(randomBetween(980, 1035).toFixed(1)),
            randomInt(20, 90),
            randomInt(50, 180),
            randomInt(50, 180),
            randomInt(50, 180),
            randomInt(200, 900),
            day.toISOString(),
          ],
        );
        results.picoLogs += 1;

        const visits = randomInt(
          0,
          Math.max(1, Math.round(room.maxOccupancy / 2)),
        );
        for (let i = 0; i < visits; i += 1) {
          const checkIn = new Date(day);
          checkIn.setHours(9 + randomInt(0, 7), randomInt(0, 59), 0, 0);
          const durationMinutes = randomInt(20, 120);
          const checkOut = new Date(
            checkIn.getTime() + durationMinutes * 60000,
          );

          await executeStatement(
            `INSERT INTO visitor_logs
              (externalId, visitorID, name, visitorName, phoneNumber, roomID, checkInTime, checkOutTime, duration)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `DEMO_${room.roomID}_${checkIn.getTime()}_${i}`,
              "Demo Visitor",
              "Demo Visitor",
              "0400000000",
              room.roomID,
              checkIn.toISOString(),
              checkOut.toISOString(),
              durationMinutes,
            ],
          );
          results.visitorLogs += 1;
        }
      }
    }

    return res.json({ success: true, days, rooms: rooms.length, ...results });
  } catch (error) {
    console.error("Error seeding demo analytics:", error);
    return res.status(500).json({ error: "Failed to seed demo analytics" });
  }
});

app.delete("/api/rooms/:roomId", async (req, res) => {
  try {
    const roomId = parseInt(req.params.roomId);
    const result = await executeStatement("DELETE FROM room WHERE roomID = ?", [
      roomId,
    ]);
    res.json({
      success: true,
      deleted: result.changes > 0,
      roomId: roomId,
    });
  } catch (error) {
    console.error("Error deleting room:", error);
    res.status(500).json({ error: "Failed to delete room" });
  }
});

//gets all rooms/cages for dropdown selection
app.get("/api/rooms", async (req, res) => {
  try {
    const rooms = await executeQuery(
      `SELECT roomID, roomName, roomStatus, maxOccupancy, currentOccupancy FROM room ORDER BY roomName`,
    );
    res.json(rooms);
  } catch (error) {
    console.error("Error fetching rooms:", error);
    res.status(500).json({ error: "Failed to fetch rooms" });
  }
});

app.get("/api/testServer", (req, res) => {
  try {
    console.log("Test Server Endpoint Hit");
    broadcastAlarm(5, "B74"); // Example roomID and roomName for testing
    console.log("Sent Alarm Broadcast");
    res.end("Server up!");
  } catch (error) {
    res.end("Error found: ", error);
  }
});

app.post("/api/delete-old-room", async (req, res) => {
  try {
    const result = await executeStatement("DELETE FROM room WHERE roomID = 70");
    res.json({
      success: true,
      deleted: result.changes || 0,
    });
  } catch (error) {
    console.error("Error deleting room:", error);
    res.status(500).json({ error: "Failed to delete room" });
  }
});

// Appointments
app.get("/api/appointments", async (req, res) => {
  try {
    const appointments = await AppointmentDAO.listAppointments();
    res.json(appointments);
  } catch (error) {
    console.error("Failed to fetch appointments:", error);
    res.status(500).json({ error: "Failed to fetch appointments" });
  }
});

app.delete("/api/appointments/:appointmentId", async (req, res) => {
  try {
    const { appointmentId } = req.params;
    await AppointmentDAO.deleteAppointment(appointmentId);
    res.json({ success: true });
  } catch (error) {
    console.error("Failed to delete appointment:", error);
    res.status(500).json({ error: "Failed to delete appointment" });
  }
});

app.post("/api/appointments", async (req, res) => {
  try {
    const {
      visitorIdOrName,
      staffIdOrName,
      roomIdOrName, // For zoo sessions - cage name
      title,
      durationMinutes,
      difficulty,
      startTime,
      isPrivate,
    } = req.body || {};

    console.log("Incoming appointment payload:", {
      visitorIdOrName,
      staffIdOrName,
      roomIdOrName,
      title,
      durationMinutes,
      difficulty,
      startTime,
      isPrivate,
    });

    // For zoo sessions (isPrivate=1), roomIdOrName is used instead of staffIdOrName
    const hasLocationOrStaff = staffIdOrName || roomIdOrName;
    if (!visitorIdOrName || !hasLocationOrStaff || !title || !startTime) {
      return res.status(400).json({
        error:
          "visitorIdOrName, staffIdOrName (or roomIdOrName for zoo), title, and startTime are required",
      });
    }

    const appointmentTypeValue = title;

    const appointment = await AppointmentDAO.createAppointment({
      visitorIdOrName,
      staffIdOrName: staffIdOrName || null,
      roomIdOrName: roomIdOrName || null,
      title: appointmentTypeValue,
      durationMinutes,
      startTime,
      isPrivate: isPrivate || 0,
    });

    console.log("Appointment created:", appointment);

    const appointmentMessage = `APPOINTMENT: ${visitorIdOrName || "Visitor"} at ${startTime} for ${staffIdOrName || roomIdOrName || "staff"}`;
    notifyAppointmentTelegram(appointmentMessage).catch(() => {});

    res.json(appointment);
  } catch (error) {
    console.error("Failed to create appointment:", error);
    res.status(500).json({ error: "Failed to create appointment" });
  }
});

// Branches
app.get("/api/branches", async (req, res) => {
  try {
    let branches = await BranchDAO.getAllBranches();
    if (branches.length === 0) {
      await BranchDAO.addBranch("Main");
      branches = ["Main"];
    }
    res.json({ branches });
  } catch (error) {
    console.error("Error loading branches:", error);
    res.status(500).json({ error: "Failed to load branches" });
  }
});

app.post("/api/branches", async (req, res) => {
  try {
    const { name } = req.body || {};
    const trimmed = typeof name === "string" ? name.trim() : "";
    if (!trimmed) {
      return res.status(400).json({ error: "Branch name is required" });
    }

    const result = await BranchDAO.addBranch(trimmed);
    if (!result.changes) {
      return res.status(409).json({ error: "Branch already exists" });
    }

    res.status(201).json({ name: trimmed });
  } catch (error) {
    console.error("Error creating branch:", error);
    res.status(500).json({ error: "Failed to create branch" });
  }
});

// Animal types
app.get("/api/animal-types", async (req, res) => {
  try {
    const animalTypes = await AnimalTypeDAO.listAnimalTypes();
    res.json(animalTypes);
  } catch (error) {
    console.error("Error loading animal types:", error);
    res.status(500).json({ error: "Failed to load animal types" });
  }
});

app.post("/api/animal-types", async (req, res) => {
  try {
    const { name, minSafeTemperature, maxSafeTemperature } = req.body || {};
    const trimmedName = typeof name === "string" ? name.trim() : "";
    const min = Number(minSafeTemperature);
    const max = Number(maxSafeTemperature);
    console.log(`(DEBUG - WS) Name ${name} minTemp ${min} maxTemp ${max}`);

    if (!trimmedName || !Number.isFinite(min) || !Number.isFinite(max)) {
      return res.status(400).json({
        error: "name, minSafeTemperature and maxSafeTemperature are required",
      });
    }

    if (min > max) {
      return res.status(400).json({
        error: "minSafeTemperature cannot be greater than maxSafeTemperature",
      });
    }

    const created = await AnimalTypeDAO.createAnimalType({
      name: trimmedName,
      minSafeTemperature: min,
      maxSafeTemperature: max,
    });

    return res.status(201).json(created);
  } catch (error) {
    if (
      String(error?.message || "")
        .toLowerCase()
        .includes("unique")
    ) {
      return res.status(409).json({ error: "Animal type already exists" });
    }

    console.error("Error creating animal type:", error);
    return res.status(500).json({ error: "Failed to create animal type" });
  }
});

// Rooms & Map
app.post("/api/saveMapLayout", async (req, res) => {
  try {
    const { branchName, rows, columns: cols, mapName, rooms } = req.body;
    const safeBranchName =
      typeof branchName === "string" && branchName.trim()
        ? branchName.trim()
        : "Main";

    console.log("Incoming map layout payload:", {
      branchName: safeBranchName,
      mapName,
      rows,
      columns: cols,
      roomsCount: rooms?.length || 0,
    });

    /*     if (!branchName || typeof branchName !== "string") {
      return res.status(400).json({ error: "Branch name is required" });
    } */
    if (!mapName || typeof mapName !== "string") {
      return res.status(400).json({ error: "Map name is required" });
    }
    if (!Number.isInteger(rows) || rows <= 0) {
      return res.status(400).json({ error: "rows must be positive integer" });
    }
    if (!Number.isInteger(cols) || cols <= 0) {
      return res
        .status(400)
        .json({ error: "columns must be positive integer" });
    }
    if (!Array.isArray(rooms)) {
      return res.status(400).json({ error: "rooms must be an array" });
    }

    await BranchDAO.addBranch(safeBranchName);

    const map = await MapDAO.createMap({
      mapName: mapName.trim(),
      rows,
      columns: cols,
      branchName: safeBranchName,
    });
    const mapID = map.mapID;

    for (const element of rooms) {
      const positionJSON = JSON.stringify(element.cells);
      await WardDAO.createWard({
        mapID: mapID || 0,
        roomName: element.name,
        position: positionJSON,
        maxOccupancy: element.maxCapacity,
        currentOccupancy: element.currentOccupancy || 0,
        numberOfNurses: element.nurses || 0,
        animalTypeId:
          element.animalTypeId !== undefined && element.animalTypeId !== null
            ? Number(element.animalTypeId)
            : null,
      });
    }

    console.log("Map layout created:", {
      mapID: map.mapID,
      mapName: map.mapName,
      branchName: map.branchName,
      rows: map.rows,
      columns: map.columns,
      roomsCreated: rooms.length,
    });

    res
      .status(201)
      .json({ message: "Map and rooms saved successfully", mapID });
  } catch (err) {
    console.error("Error on Save Map Layout: ", err);
    return res.status(500).json({ error: "Save Map Error" });
  }
});

app.post("/api/loadMapLayout", async (req, res) => {
  try {
    const { mapID, branchName } = req.body;
    let mapDetails = null;

    if (branchName) mapDetails = await MapDAO.getLatestMapByBranch(branchName);
    else if (mapID) mapDetails = await MapDAO.getMapById(mapID);

    if (!mapDetails) {
      return res.json({ mapName: null, rows: 0, columns: 0, wards: [] });
    }

    const wardRows = await MapDAO.getWardsByMap(mapDetails.mapID);
    const wards = wardRows.map((row) => ({
      id: row.roomID,
      name: row.roomName,
      capacity: {
        max: row.maxOccupancy,
        current: row.currentOccupancy,
      },
      position: JSON.parse(row.position),
      nurses: row.numberOfNurses,
      animalTypeId: row.animalTypeId ?? null,
    }));

    res.json({
      mapName: mapDetails.mapName,
      rows: mapDetails.rows,
      columns: mapDetails.columns,
      wards,
    });
  } catch (err) {
    console.log("Error on Load Map Layout: ", err);
    return res.status(500).json({ error: "Load Map Error" });
  }
});

app.post("/api/removeRoom", async (req, res) => {
  try {
    const roomID = req.body.roomId;
    console.log("Removing Room ID: ", roomID);
    await WardDAO.deleteWard(roomID);
    res.json({ message: "Room removed successfully" });
  } catch (error) {
    console.log("Error on Remove Room: ", error);
    res.status(500).json({ error: "Internal Error on removing room" });
  }
});

//Sensor information
app.post("/api/sensorInfo", async (req, res) => {
  try {
    const data = req.body;

    console.log("SENSOR INFO RECEIVED:");
    console.log(JSON.stringify(data, null, 2));

    if (!data.id) {
      return res.status(400).json({ error: "Missing sensor id" });
    }

    sensorInfoStore.set(data.id, {
      ...data,
      lastSeen: new Date().toISOString(),
    });
    const test = 10;

    const previousState = batteryAlertState.get(data.id);

    // Only act if state changed
    if (previousState) {
      batteryAlertState.set(data.id, isLow);

      if (test < 20) {
        try {
          await AlertLogDAO.logAlert({
            type: "BATTERY_ROOM",
            code: "Battery Alert",
            meaning: "Sensor battery low",
            description: `Battery low in ${data.roomName || "room"} (${data.roomID}) - Sensor ${data.id}: ${data.battery}%`,
            roomID: Number(data.roomID) || null,
            roomName: data.roomName || null,
          });
        } catch (error) {
          console.error("Failed to persist BATTERY log:", error);
        }
        const batteryMessage = {
          type: "BATTERY_ALERT",
          roomID: data.roomID,
          roomName: data.roomName,
          sensorID: data.id,
          batteryLevel: data.battery,
          ts: Date.now(),
        };
        wss.clients.forEach((client) => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(batteryMessage));
          }
        });
      }
    }
    res.json({ status: "ok" });
  } catch (err) {
    console.error("sensorInfo error:", err);
    res.status(500).json({ error: "sensorInfo failed" });
  }
});

app.get("/api/sensorInfo", async (req, res) => {
  try {
    const all = Array.from(sensorInfoStore.values());
    res.json(all);
  } catch (err) {
    console.error("get sensorInfo error:", err);
    res.status(500).json({ error: "get sensorInfo failed" });
  }
});

// Room Temperature
app.get("/api/roomTemperature/:roomID", async (req, res) => {
  try {
    const roomID = Number(req.params.roomID);
    if (Number.isNaN(roomID))
      return res.status(400).json({ error: "Invalid roomID" });

    const latestTemp = await WardDAO.getLatestTemperature(roomID);
    return res.json({ roomID, temperature: latestTemp });
  } catch (error) {
    console.log("Error fetching room temperature", error);
    return res.status(500).json({ error: "Failed to fetch room temperature" });
  }
});

// Temperature history (per branch)
app.get("/api/temperature/history", async (req, res) => {
  try {
    const branchNameRaw = req.query.branchName;
    const branchName =
      typeof branchNameRaw === "string" && branchNameRaw.trim()
        ? branchNameRaw.trim()
        : null;
    if (!branchName) {
      return res.status(400).json({ error: "branchName is required" });
    }
    const bucket = req.query.bucket;
    const requestedDays = Number(req.query.days) || 14;
    const range = req.query.range;
    const roomIdRaw = req.query.roomId;
    const parsedRoomId =
      roomIdRaw !== undefined && roomIdRaw !== null && roomIdRaw !== ""
        ? Number(roomIdRaw)
        : null;
    const roomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    if (bucket) {
      const {
        days,
        bucket: bucketType,
        bucketCount,
        step,
        startIso,
      } = getBucketConfig(requestedDays, bucket, range);
      const buckets = await executeQuery(
        `
        WITH RECURSIVE buckets(ts, n) AS (
          SELECT datetime(?) as ts, 1 as n
          UNION ALL
          SELECT datetime(ts, ?), n + 1 FROM buckets WHERE n < ?
        )
        SELECT
          ts as timestamp,
          AVG(
            CASE
              WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
               AND (? IS NULL OR r.roomID = ?)
              THEN t.temperature
            END
          ) as averageTemperature
        FROM buckets
        LEFT JOIN temperature_logs t
          ON datetime(t.createdAt, 'localtime') >= ts
         AND datetime(t.createdAt, 'localtime') < datetime(ts, ?)
        LEFT JOIN room r ON t.roomID = r.roomID
        LEFT JOIN maps m ON r.mapID = m.mapID
        GROUP BY ts
        ORDER BY ts ASC
        `,
        [
          startIso,
          step,
          bucketCount,
          branchName,
          branchName,
          roomId,
          roomId,
          step,
        ],
      );
      return res.json({
        branchName,
        roomId,
        days,
        bucket: bucketType,
        buckets,
      });
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 200);
    const rows = await executeQuery(
      `
      SELECT roomID, roomName, temperature, createdAt, logID
      FROM (
        SELECT
          t.roomID as roomID,
          r.roomName as roomName,
          t.temperature as temperature,
          t.createdAt as createdAt,
          t.logID as logID,
          ROW_NUMBER() OVER (PARTITION BY t.roomID ORDER BY t.logID DESC) as rn
        FROM temperature_logs t
        JOIN room r ON t.roomID = r.roomID
        JOIN maps m ON r.mapID = m.mapID
        WHERE m.branchName = ?
      )
      WHERE rn <= ?
      ORDER BY roomID ASC, logID ASC
      `,
      [branchName, limit],
    );

    const averages = await executeQuery(
      `
      SELECT AVG(temp) as averageTemperature
      FROM (
        SELECT t.roomID, t.temperature as temp
        FROM temperature_logs t
        JOIN room r ON t.roomID = r.roomID
        JOIN maps m ON r.mapID = m.mapID
        WHERE m.branchName = ?
          AND t.logID IN (
            SELECT MAX(logID) FROM temperature_logs GROUP BY roomID
          )
      )
      `,
      [branchName],
    );

    const rooms = {};
    rows.forEach((row) => {
      const key = row.roomID;
      if (!rooms[key]) {
        rooms[key] = {
          roomID: row.roomID,
          roomName: row.roomName,
          readings: [],
        };
      }
      rooms[key].readings.push({
        temperature: row.temperature,
        createdAt: row.createdAt,
        logID: row.logID,
      });
    });

    res.json({
      branchName,
      averageTemperature:
        averages.length && averages[0].averageTemperature !== null
          ? Number(averages[0].averageTemperature)
          : null,
      rooms: Object.values(rooms),
    });
  } catch (error) {
    console.error("Error fetching temperature history:", error);
    res.status(500).json({ error: "Failed to fetch temperature history" });
  }
});

app.get("/api/pico/history", async (req, res) => {
  try {
    const branchNameRaw = req.query.branchName;
    const branchName =
      typeof branchNameRaw === "string" && branchNameRaw.trim()
        ? branchNameRaw.trim()
        : null;
    if (!branchName) {
      return res.status(400).json({ error: "branchName is required" });
    }
    const bucket = req.query.bucket;
    const requestedDays = Number(req.query.days) || 14;
    const range = req.query.range;
    const roomIdRaw = req.query.roomId;
    const parsedRoomId =
      roomIdRaw !== undefined && roomIdRaw !== null && roomIdRaw !== ""
        ? Number(roomIdRaw)
        : null;
    const roomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    if (bucket) {
      const {
        days,
        bucket: bucketType,
        bucketCount,
        step,
        startIso,
      } = getBucketConfig(requestedDays, bucket, range);
      const buckets = await PicoSensorDAO.getBucketedReadings({
        startIso,
        bucketCount,
        step,
        branchName,
        roomId,
      });
      return res.json({ days, bucket: bucketType, buckets });
    }

    return res.status(400).json({ error: "bucket is required" });
  } catch (error) {
    console.error("Error fetching pico history:", error);
    res.status(500).json({ error: "Failed to fetch pico history" });
  }
});

app.post("/api/roomTemperature", async (req, res) => {
  try {
    const { roomID, temperature, humidity } = req.body;
    const parsedRoomID = Number(roomID);
    const parsedTemperature = Number(temperature);

    if (!Number.isFinite(parsedRoomID) || !Number.isFinite(parsedTemperature)) {
      return res
        .status(400)
        .json({ error: "roomID and temperature must be valid numbers" });
    }

    console.log(
      "Room ID: ",
      parsedRoomID,
      " Temperature: ",
      parsedTemperature,
      "Humidity",
      humidity,
    );
    await WardDAO.logRoomTemperature(parsedRoomID, parsedTemperature);
    await checkAndBroadcastTemperatureAlert(parsedRoomID, parsedTemperature);
    res.end("Room Temperature Logged");
  } catch (err) {
    console.log("Error on Room Temperature", err);
    res.status(500).json({ error: "Failed to log room temperature" });
  }
});

// Pico sensor readings (sound/light/humidity/pressure)
app.post("/api/pico/readings", async (req, res) => {
  try {
    const {
      roomID,
      humidity,
      pressure,
      soundLevel,
      lightR,
      lightG,
      lightB,
      lightC,
    } = req.body || {};

    const parsedRoomID = Number(roomID);
    if (!Number.isFinite(parsedRoomID)) {
      return res.status(400).json({ error: "roomID is required" });
    }

    await PicoSensorDAO.logReading({
      roomID: parsedRoomID,
      humidity: Number.isFinite(Number(humidity)) ? Number(humidity) : null,
      pressure: Number.isFinite(Number(pressure)) ? Number(pressure) : null,
      soundLevel: Number.isFinite(Number(soundLevel))
        ? Number(soundLevel)
        : null,
      lightR: Number.isFinite(Number(lightR)) ? Number(lightR) : null,
      lightG: Number.isFinite(Number(lightG)) ? Number(lightG) : null,
      lightB: Number.isFinite(Number(lightB)) ? Number(lightB) : null,
      lightC: Number.isFinite(Number(lightC)) ? Number(lightC) : null,
      createdAt: new Date().toISOString(),
    });

    res.json({ success: true });
  } catch (err) {
    console.error("Error logging pico reading:", err);
    res.status(500).json({ error: "Failed to log pico reading" });
  }
});

// Alarms
app.post("/api/patientAlarm", async (req, res) => {
  try {
    const roomID = req.body.roomID;
    console.log("Patient Alarm activated in room: ", roomID);
    const roomInfo = await WardDAO.getWardById(roomID);
    broadcastAlarm(roomID, roomInfo.roomName);
    res.status(200).json({ success: true, roomInfo });
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// Staff
app.get("/api/loadStaff", async (req, res) => {
  try {
    const staff = await StaffDAO.getAllStaff();
    return res.json({ staff });
  } catch (err) {
    console.error("GET /api/staff failed:", err);
    return res.status(500).json({ error: "FAILED_TO_LOAD_STAFF" });
  }
});
app.post("/api/addStaffSensor", async (req, res) => {
  try {
    const staffName = req.body;
    console.log("Staff name using (WEBSERVER) : ", staffName);
    if (!staffName) {
      return res.status(400).json({ error: "Staff name is required" });
    }
    const staffID = await StaffDAO.createStaffSensor(staffName);
    console.log("Created: ", staffID);
    res.status(201).json({ staffID: staffID });
  } catch (error) {
    console.error("WEBSERVER: Failed to add staff sensor", error);
    res.status(500).json({ error: "Failed to add staff sensor" });
  }
});
app.post("/api/addStaff", async (req, res) => {
  try {
    const staffName = req.body.name;
    const email = req.body.email;
    const staffType = req.body.staffType;
    if (!staffName || !staffType) {
      return res.status(400).json({ error: "required fields missing" });
    }
    const staffID = await StaffDAO.createStaff({
      name: staffName,
      email: email || null,
      staffType: staffType,
    });
    console.log("Added staff on server with ID: ", staffID);
    res.status(201).json({ staffID: staffID });
    console.log("Adding Staff on server. Values: ", staffID, staffName, email);
  } catch (error) {
    console.error("Failed to add staff on server: ", error);
    res.status(500).json({ error: `Failed to add staff on server: ${error} ` });
  }
});
app.post("/api/staff/assignBranch", async (req, res) => {
  try {
    const { email, branchName, name, staffType } = req.body;
    if (!email || !branchName || !name || !staffType) {
      return res.status(400).json({ error: "Required fields missing" });
    }

    const existing = await StaffDAO.getStaffByEmail(email);
    if (existing) {
      const updated = await StaffDAO.updateStaff(existing.staffID, {
        branchName,
      });
      return res.json(updated);
    }

    const created = await StaffDAO.createStaff({
      email,
      name,
      staffType,
      branchName,
    });
    return res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ error: "Failed to assign branch" });
  }
});
app.post("/api/removeStaffById", async (req, res) => {
  try {
    const staffID = req.body.staffID;
    console.log("Removing Staff ID: ", staffID);
    await StaffDAO.deleteStaff(staffID);
    res.json({ message: "Staff removed successfully" });
  } catch (error) {
    console.log("Error on Remove Staff: ", error);
    res.status(500).json({ error: "Internal Error on removing staff" });
  }
});
// update staff type
app.patch("/api/staff/:staffID/type", async (req, res) => {
  try {
    const staffID = Number(req.params.staffID);
    const { staffType } = req.body ?? {};

    if (!Number.isInteger(staffID) || staffID <= 0) {
      // check if ID valid
      return res.status(400).json({ error: "STAFF_ID_INVALID" });
    }
    if (!staffType || typeof staffType !== "string") {
      // check if type valid
      return res.status(400).json({ error: "STAFF_TYPE_REQUIRED" });
    }

    const updated = await StaffDAO.updateStaffType(staffID, staffType); // call DAO to update DB
    if (!updated) return res.status(404).json({ error: "STAFF_NOT_FOUND" });

    const staff = await StaffDAO.getStaffById(staffID);
    const staffName = staff?.name || `Staff ${staffID}`;
    const message = `STAFF UPDATE: ${staffName} type set to ${staffType}`;
    notifyStaffUpdateTelegram(message).catch(() => {});

    return res.json({ updated: true, staffID, staffType });
  } catch (err) {
    console.error("PATCH /api/staff/:staffID/type failed:", err);
    return res.status(500).json({ error: "FAILED_TO_UPDATE_STAFF_TYPE" });
  }
});

// Assign staff to room/cage (used for zoo domain staff monitoring)
app.patch("/api/staff/:staffID/room", async (req, res) => {
  try {
    const staffID = Number(req.params.staffID);
    const { roomID } = req.body ?? {};

    if (!Number.isInteger(staffID) || staffID <= 0) {
      return res.status(400).json({ error: "STAFF_ID_INVALID" });
    }
    if (roomID === undefined || roomID === null) {
      return res.status(400).json({ error: "ROOM_ID_REQUIRED" });
    }

    const updated = await StaffDAO.updateStaff(staffID, {
      currentRoomID: roomID,
    });
    if (!updated) return res.status(404).json({ error: "STAFF_NOT_FOUND" });

    console.log(`Staff ${staffID} assigned to room/cage ${roomID}`);
    return res.json({ updated: true, staffID, roomID });
  } catch (err) {
    console.error("PATCH /api/staff/:staffID/room failed:", err);
    return res.status(500).json({ error: "FAILED_TO_ASSIGN_ROOM" });
  }
});

// Visitors
app.get("/api/visitors/active", async (req, res) => {
  try {
    const visitors = await VisitorDAO.getActiveVisitors();
    return res.json(visitors);
  } catch (error) {
    console.error("Error fetching active visitors:", error);
    return res.status(500).json({ error: "Failed to fetch active visitors" });
  }
});
app.post("/api/visitors/clear-logs", async (req, res) => {
  try {
    console.log("Clearing visitor logs");
    await Promise.all([
      VisitorDAO.clearVisitorLogs(),
      AlertLogDAO.clearAlertLogs(),
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error("Error clearing visitor logs:", error);
    return res.status(500).json({ error: "Failed to clear visitor logs" });
  }
});
app.post("/api/visitors/sync", async (req, res) => {
  try {
    const { visitors } = req.body || {};
    if (!Array.isArray(visitors))
      return res.status(400).json({ error: "visitors array is required" });

    for (const visitor of visitors) {
      const existing = await VisitorDAO.getVisitorByName(visitor.name);
      if (existing) {
        await VisitorDAO.updateVisitor(existing.visitorID, {
          currentRoomID: visitor.roomId,
        });
      } else {
        await VisitorDAO.createVisitor({
          name: visitor.name,
          currentRoomID: visitor.roomId,
        });
      }
    }

    return res.json({ success: true, synced: visitors.length });
  } catch (error) {
    console.error("Error syncing visitors:", error);
    return res.status(500).json({ error: "Failed to sync visitors" });
  }
});

app.get("/api/roomEntered/:staffID", async (req, res) => {
  try {
    const staffID = Number(req.params.staffID);
    if (Number.isNaN(staffID)) {
      return res.status(400).json({ error: "Invalid staffID" });
    }

    // Get staff info
    const staff = await StaffDAO.getStaffById(staffID);
    if (!staff) {
      return res.status(404).json({ error: "Staff not found" });
    }

    // Optionally get room details
    let roomName = null;
    if (staff.currentRoomID) {
      const room = await WardDAO.getWardById(staff.currentRoomID);
      roomName = room ? room.roomName : null;
    }

    return res.json({
      staffID: staff.staffID,
      currentRoomID: staff.currentRoomID,
      currentRoomName: roomName,
    });
  } catch (error) {
    console.error("Error fetching staff room:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});

app.post("/api/roomEntered", async (req, res) => {
  try {
    const staffID = req.body.staffID;
    let roomID = Number(req.body.closestRouter);

    roomID = -48 == roomID ? 2 : roomID;
    console.log(staffID, "Entered: ", roomID);

    const staff = await StaffDAO.getStaffById(staffID);
    if (!staff) {
      console.log("Staff not found");
      return res.status(404).json({ error: "Staff not found" });
    } else {
      StaffDAO.updateStaff(staffID, {
        currentRoomID: roomID,
      });
    }
    console.log(staff);

    // switch (roomID) {
    //   case 1:
    //     roomID = staffID;
    //     break;
    //   case 2:
    //     roomID = staffID;
    //     break;
    //   case 3:
    //     roomID = staffID;
    //     break;
    //   case 4:
    //     roomID = staffID;
    //     break;
    //   case 5:
    //     roomID = staffID;
    //     break;
    //   case 6:
    //     roomID = staffID;
    //     break;
    //   case -48:
    //     roomID = 2;
    //   default:
    //     break;
    // }

    broadcastStaffInOut(staffID, roomID, "IN");
  } catch (error) {
    res.send(500).json({ error: "Internal Error on loggin entry" });
  }
});

app.get("/api/visitors/logs", async (req, res) => {
  try {
    const daysRaw = req.query.days;
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 2000);
    const roomIdRaw = req.query.roomId;
    const branchNameRaw = req.query.branchName;
    const branchName =
      typeof branchNameRaw === "string" && branchNameRaw.trim()
        ? branchNameRaw.trim()
        : null;
    const parsedRoomId =
      roomIdRaw !== undefined && roomIdRaw !== null && roomIdRaw !== ""
        ? Number(roomIdRaw)
        : null;
    const roomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    if (daysRaw !== undefined) {
      const days = Math.min(Math.max(Number(daysRaw) || 14, 1), 90);
      const rangeEnd = new Date();
      const rangeStart = new Date(rangeEnd);
      rangeStart.setDate(rangeStart.getDate() - days);
      const rangeEndStr = rangeEnd.toISOString();
      const rangeStartStr = rangeStart.toISOString();
      const logs = await executeQuery(
        `
        SELECT
          v.logID,
          v.externalId,
          v.visitorID,
          COALESCE(v.visitorName, v.name) as visitorName,
          v.phoneNumber,
          v.roomID,
          v.checkInTime,
          v.checkOutTime,
          v.duration
        FROM visitor_logs v
        LEFT JOIN room r ON v.roomID = r.roomID
        LEFT JOIN maps m ON r.mapID = m.mapID
        WHERE v.checkInTime IS NOT NULL
          AND datetime(v.checkInTime) < datetime(?)
          AND (v.checkOutTime IS NULL OR datetime(v.checkOutTime) >= datetime(?))
          AND (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
          AND (? IS NULL OR v.roomID = ?)
        ORDER BY v.checkInTime DESC
        LIMIT ?
        `,
        [
          rangeEndStr,
          rangeStartStr,
          branchName,
          branchName,
          roomId,
          roomId,
          limit,
        ],
      );
      console.log(
        `[Server /LOGS] Returning ${logs.length} visitor logs (range)`,
      );
      return res.json(logs);
    }

    const logs = await executeQuery(
      `
      SELECT
        logID,
        externalId,
        visitorID,
        COALESCE(visitorName, name) as visitorName,
        phoneNumber,
        roomID,
        checkInTime,
        checkOutTime,
        duration
      FROM visitor_logs
      ORDER BY checkInTime DESC
      LIMIT ?
      `,
      [limit],
    );
    console.log(`[Server /LOGS] Returning ${logs.length} visitor logs`);
    return res.json(logs);
  } catch (error) {
    console.error("Error fetching visitor logs:", error);
    return res.status(500).json({ error: "Failed to fetch visitor logs" });
  }
});

app.get("/api/alerts/logs", async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 2000);
    const days = Number(req.query.days);
    const roomId = req.query.roomId;
    const logs = await AlertLogDAO.getAlertLogs({ limit, days, roomId });
    return res.json(logs);
  } catch (error) {
    console.error("Error fetching alert logs:", error);
    return res.status(500).json({ error: "Failed to fetch alert logs" });
  }
});

app.get("/api/logs", async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 2000);
    const roomIdRaw = req.query.roomId;
    const parsedRoomId =
      roomIdRaw !== undefined && roomIdRaw !== null && roomIdRaw !== ""
        ? Number(roomIdRaw)
        : null;
    const roomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    const [visitorLogs, alertLogs] = await Promise.all([
      executeQuery(
        `
        SELECT
          v.logID,
          "visitor" as logType,
          COALESCE(v.visitorName, v.name) as title,
          "Visitor movement" as subtitle,
          v.roomID,
          v.checkInTime as timestamp,
          v.checkInTime,
          v.checkOutTime,
          v.duration,
          v.phoneNumber,
          NULL as alertType,
          NULL as status,
          NULL as meaning,
          NULL as description
        FROM visitor_logs v
        WHERE (? IS NULL OR v.roomID = ?)
        ORDER BY datetime(v.checkInTime) DESC
        LIMIT ?
        `,
        [roomId, roomId, limit],
      ),
      AlertLogDAO.getAlertLogs({ limit, roomId }),
    ]);

    const mappedAlertLogs = alertLogs.map((log) => ({
      logID: log.logID,
      logType: "alert",
      title: log.code,
      subtitle: log.meaning || "Alert",
      roomID: log.roomID,
      timestamp: log.createdAt,
      checkInTime: null,
      checkOutTime: null,
      duration: null,
      phoneNumber: null,
      alertType: log.alertType,
      status: log.status,
      meaning: log.meaning,
      description: log.description,
      roomName: log.roomName,
    }));

    const merged = [...visitorLogs, ...mappedAlertLogs]
      .filter((entry) => entry.timestamp)
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )
      .slice(0, limit);

    return res.json(merged);
  } catch (error) {
    console.error("Error fetching merged logs:", error);
    return res.status(500).json({ error: "Failed to fetch logs" });
  }
});

// Analytics
app.get("/api/analytics/visitors", async (req, res) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 90);
    const [dailyCounts, peakHour] = await Promise.all([
      AnalyticsDAO.getDailyVisitorCounts(days),
      AnalyticsDAO.getPeakVisitorHour(days),
    ]);
    res.json({ days, dailyCounts, peakHour });
  } catch (error) {
    console.error("Error fetching visitor analytics:", error);
    res.status(500).json({ error: "Failed to fetch visitor analytics" });
  }
});

app.get("/api/analytics/visit-durations", async (req, res) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 90);
    const stats = await AnalyticsDAO.getVisitDurationStats(days);
    res.json({ days, ...stats });
  } catch (error) {
    console.error("Error fetching visit duration analytics:", error);
    res.status(500).json({ error: "Failed to fetch visit duration analytics" });
  }
});

app.get("/api/analytics/occupancy-trends", async (req, res) => {
  try {
    const requestedDays = Number(req.query.days) || 14;
    const bucket = req.query.bucket;
    const range = req.query.range;
    const branchNameRaw = req.query.branchName;
    const branchName =
      typeof branchNameRaw === "string" && branchNameRaw.trim()
        ? branchNameRaw.trim()
        : null;
    const roomIdRaw = req.query.roomId;
    const parsedRoomId =
      roomIdRaw !== undefined && roomIdRaw !== null && roomIdRaw !== ""
        ? Number(roomIdRaw)
        : null;
    const roomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    if (bucket) {
      const {
        days,
        bucket: bucketType,
        bucketCount,
        step,
        startIso,
      } = getBucketConfig(requestedDays, bucket, range);
      const buckets = await AnalyticsDAO.getOccupancyBuckets({
        startIso,
        bucketCount,
        step,
        branchName,
        roomId,
      });
      return res.json({ days, bucket: bucketType, buckets });
    }

    const days = Math.min(Math.max(requestedDays, 1), 90);
    const trends = await AnalyticsDAO.getOccupancyTrends(days);
    return res.json({ days, ...trends });
  } catch (error) {
    console.error("Error fetching occupancy trends:", error);
    res.status(500).json({ error: "Failed to fetch occupancy trends" });
  }
});

// Threshold settings
app.get("/api/settings/thresholds", async (req, res) => {
  try {
    const thresholds = await SettingsDAO.getThresholds();
    const [occupancyBreaches, temperatureBreaches] = await Promise.all([
      SettingsDAO.getOccupancyBreaches(thresholds.occupancyPercent),
      SettingsDAO.getTemperatureBreaches(thresholds.maxTemperature),
    ]);
    notifyThresholdAlertTelegram(occupancyBreaches, temperatureBreaches);
    res.json({ thresholds, occupancyBreaches, temperatureBreaches });
  } catch (error) {
    console.error("Error fetching thresholds:", error);
    res.status(500).json({ error: "Failed to fetch thresholds" });
  }
});

// Telegram settings
app.get("/api/settings/telegram", async (req, res) => {
  try {
    const settings = await TelegramSettingsDAO.getSettings();
    const effective = {
      adminChatId: settings.adminChatId || TELEGRAM_CHAT_IDS_ENV.admin || null,
      staffChatId: settings.staffChatId || TELEGRAM_CHAT_IDS_ENV.staff || null,
    };
    res.json({ settings: effective });
  } catch (error) {
    console.error("Error fetching telegram settings:", error);
    res.status(500).json({ error: "Failed to fetch telegram settings" });
  }
});

app.post("/api/settings/telegram", async (req, res) => {
  try {
    const normalize = (value) =>
      typeof value === "string" ? value.trim() : "";

    const adminChatId = normalize(req.body?.adminChatId) || null;
    const staffChatId = normalize(req.body?.staffChatId) || null;

    const settings = await TelegramSettingsDAO.updateSettings({
      adminChatId,
      staffChatId,
    });

    telegramChatIds = {
      admin: settings.adminChatId || null,
      staff: settings.staffChatId || null,
    };

    res.json({ settings });
  } catch (error) {
    console.error("Error updating telegram settings:", error);
    res.status(500).json({ error: "Failed to update telegram settings" });
  }
});

app.post("/api/settings/telegram/test", async (req, res) => {
  try {
    const adminMessage = "TELEGRAM TEST: Admin channel is configured.";
    const staffMessage = "TELEGRAM TEST: Staff channel is configured.";
    const [adminResult, staffResult] = await Promise.all([
      notifyRoles(["admin"], adminMessage),
      notifyRoles(["staff"], staffMessage),
    ]);
    res.json({ success: true, adminResult, staffResult });
  } catch (error) {
    console.error("Error sending telegram test:", error);
    res.status(500).json({ error: "Failed to send telegram test" });
  }
});

app.post("/api/telegram/admin-message", async (req, res) => {
  try {
    const messageRaw =
      typeof req.body?.message === "string" ? req.body.message : "";
    const trimmed = messageRaw.trim();
    if (!trimmed) {
      return res.status(400).json({ error: "Message is required" });
    }
    if (trimmed.length > 500) {
      return res.status(400).json({ error: "Message is too long (max 500)" });
    }

    const recipientsRaw = Array.isArray(req.body?.recipients)
      ? req.body.recipients
      : [];
    const recipients = recipientsRaw
      .filter((role) => role === "admin" || role === "staff")
      .filter((value, index, arr) => arr.indexOf(value) === index);
    if (!recipients.length) {
      return res.status(400).json({ error: "Recipients are required" });
    }

    await notifyRoles(recipients, `ADMIN MESSAGE: ${trimmed}`);
    return res.json({ success: true });
  } catch (error) {
    console.error("Error sending admin message:", error);
    return res.status(500).json({ error: "Failed to send admin message" });
  }
});

app.post("/api/emergency/alert", async (req, res) => {
  try {
    const { code, meaning, description, action, scope, branchName, roomId } =
      req.body || {};
    if (!code || !meaning || !description || !scope) {
      return res
        .status(400)
        .json({ error: "code, meaning, description, scope are required" });
    }
    notifyEmergencyTelegram({
      code,
      meaning,
      description,
      action,
      scope,
      branchName,
      roomId,
    });
    return res.json({ success: true });
  } catch (error) {
    console.error("Error sending emergency alert:", error);
    return res.status(500).json({ error: "Failed to send emergency alert" });
  }
});

app.post("/api/settings/thresholds", async (req, res) => {
  try {
    const { occupancyPercent, maxTemperature } = req.body || {};
    const occupancy = Number(occupancyPercent);
    const temperature = Number(maxTemperature);
    if (
      Number.isNaN(occupancy) ||
      Number.isNaN(temperature) ||
      occupancy <= 0 ||
      occupancy > 100
    ) {
      return res.status(400).json({
        error: "occupancyPercent (1-100) and maxTemperature are required",
      });
    }
    const thresholds = await SettingsDAO.updateThresholds(
      occupancy,
      temperature,
    );
    const [occupancyBreaches, temperatureBreaches] = await Promise.all([
      SettingsDAO.getOccupancyBreaches(thresholds.occupancyPercent),
      SettingsDAO.getTemperatureBreaches(thresholds.maxTemperature),
    ]);
    res.json({ thresholds, occupancyBreaches, temperatureBreaches });
  } catch (error) {
    console.error("Error updating thresholds:", error);
    res.status(500).json({ error: "Failed to update thresholds" });
  }
});

app.post("/api/visitors/check-in", async (req, res) => {
  try {
    const {
      id: externalId,
      name,
      phoneNumber,
      roomId,
      appointmentId,
      zooKeeperStaffId,
    } = req.body || {};
    console.log(
      `[Check-in] START - name: ${name}, phone number: ${phoneNumber} roomId: ${roomId}, appointmentId: ${appointmentId}, zooKeeperStaffId: ${zooKeeperStaffId}`,
    );

    if (!name || !roomId)
      return res.status(400).json({ error: "name and roomId are required" });

    const existingVisitor = await VisitorDAO.getVisitorByName(name); //looks for any existing visitor record from the database by name and returns the visitor object if they've been in the system before, or null if they're a new visitor
    const previousRoomID = existingVisitor?.currentRoomID ?? null; //stores the previous room ID of the visitor if they exist, or null if they're new or don't have a current room
    console.log(
      `[Check-in] existingVisitor:`,
      existingVisitor ? `ID ${existingVisitor.visitorID}` : "none",
      `previousRoomID: ${previousRoomID}`,
    );

    //usually the previousRoomID is the waiting area if they were sent there due to staff unavailability
    //the previous room ID allows us to update the occupancy of the waiting area room correctly when the visitor moves to their new room

    // If there's an appointment, check if the staff member is available
    if (appointmentId) {
      console.log(
        `[Check-in] Has appointmentId: ${appointmentId}, checking staff availability...`,
      );
      try {
        const appointment = await executeQuery(
          `SELECT appointmentID, staffID, appointmentType, roomID FROM appointments WHERE appointmentID = ?`,
          [appointmentId],
        );

        console.log(`[Check-in] Appointment query result:`, appointment);

        if (appointment && appointment.length > 0) {
          const app = appointment[0];
          const staffID = app.staffID;
          const isZooSession = app.roomID != null; //zoo sessions have an assigned roomID

          console.log(
            `[Check-in] Found appointment, staffID: ${staffID}, isZooSession: ${isZooSession}`,
          );

          // Only check staff availability for hospital appointments (not zoo sessions)
          // Zoo sessions use private session blocking logic instead
          if (!isZooSession) {
            // Check if the staff member is currently unavailable
            const staff = await executeQuery(
              `SELECT notAvailable FROM staff WHERE staffID = ?`,
              [staffID],
            );

            if (staff && staff.length > 0 && staff[0].notAvailable === 1) {
              const waitingRooms = await executeQuery(
                `SELECT roomID, roomName FROM room WHERE roomName = ? LIMIT 1`,
                [WAITING_AREA_NAME],
              );

              if (!waitingRooms || waitingRooms.length === 0) {
                return res.status(409).json({
                  error: "waiting_area_missing",
                  message: `Can't check-in visitor, "${name}" as their doctor is busy. Waiting Area room was not found.`,
                });
              }

              const waitingRoom = waitingRooms[0];
              console.log(`[Check-in] Waiting room:`, waitingRoom);
              console.log(`[Check-in] Previous room ID:`, previousRoomID); //helps with debugging occupancy update logic

              let visitor = existingVisitor;
              if (!visitor)
                visitor = await VisitorDAO.createVisitor({
                  name,
                  currentRoomID: waitingRoom.roomID,
                });
              else
                visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
                  currentRoomID: waitingRoom.roomID,
                });

              console.log(
                `[Check-in] Visitor updated, visitorID: ${visitor.visitorID}, currentRoomID: ${visitor.currentRoomID}`,
              );

              if (previousRoomID && previousRoomID !== waitingRoom.roomID) {
                const decrementResult = await WardDAO.updateOccupancy(
                  previousRoomID,
                  false,
                );
                await broadcastRoomOccupancyUpdate(previousRoomID);
                console.log(
                  `[Check-in] Decremented previous room ${previousRoomID}:`,
                  decrementResult,
                );
              }

              if (!previousRoomID || previousRoomID !== waitingRoom.roomID) {
                console.log(
                  `[Check-in] previousRoomID: ${previousRoomID}, waitingRoom.roomID: ${waitingRoom.roomID}`,
                );
                const incrementResult = await WardDAO.updateOccupancy(
                  waitingRoom.roomID,
                  true,
                );
                console.log(`[Check-in] Increment result:`, incrementResult);
                await broadcastRoomOccupancyUpdate(waitingRoom.roomID);
                console.log(
                  `[Check-in] Incremented waiting room ${waitingRoom.roomID}:`,
                  incrementResult,
                );
              } else {
                console.log(
                  `[Check-in] NOT incrementing waiting room - previousRoomID (${previousRoomID}) equals waitingRoom.roomID (${waitingRoom.roomID})`,
                );
              }

              const existingQueueEntry = await executeQuery(
                `SELECT waitingID FROM waiting_list WHERE visitorID = ? AND requestedStaffID = ? AND status = 'waiting' LIMIT 1`,
                [visitor.visitorID, staffID],
              );

              if (!existingQueueEntry || existingQueueEntry.length === 0) {
                await WaitingListDAO.createEntry({
                  visitorID: visitor.visitorID,
                  requestedStaffID: staffID,
                  reason: "staff_unavailable",
                  status: "waiting",
                });
              }

              return res.status(409).json({
                error: "staff_unavailable",
                message: `Can't check-in visitor, "${name}" as their doctor is busy. Visitor has been sent to the Waiting Area.`,
                waitingRoomId: waitingRoom.roomID,
                waitingRoomName: waitingRoom.roomName,
                queued: true,
              });
            }
          } else {
            console.log(
              `[Check-in] Zoo session detected - skipping staff availability check, will use private session logic`,
            );
          }
        }
      } catch (appointmentError) {
        console.error(
          "Error checking staff availability:",
          appointmentError.message,
        );
        // Continue with check-in even if we can't verify availability
      }
    }

    // Check if the target room has available capacity
    const roomInfo = await executeQuery(
      `SELECT roomID, roomName, maxOccupancy, currentOccupancy FROM room WHERE roomID = ?`,
      [roomId],
    );

    console.log(`[Check-in] Room info for roomId ${roomId}:`, roomInfo);

    if (!roomInfo || roomInfo.length === 0) {
      return res.status(400).json({ error: "Room not found" });
    }

    const room = roomInfo[0];
    if (room.currentOccupancy >= room.maxOccupancy) {
      console.log(
        `[Check-in] Room ${roomId} is at capacity (${room.currentOccupancy}/${room.maxOccupancy}), routing to waiting area...`,
      );

      const waitingRooms = await executeQuery(
        `SELECT roomID, roomName FROM room WHERE roomName = ? LIMIT 1`,
        [WAITING_AREA_NAME],
      );

      if (!waitingRooms || waitingRooms.length === 0) {
        return res.status(409).json({
          error: "waiting_area_missing",
          message: `Can't check-in visitor "${name}" - room is at capacity and waiting area not found.`,
        });
      }

      const waitingRoom = waitingRooms[0];
      let visitor = existingVisitor;
      if (!visitor)
        visitor = await VisitorDAO.createVisitor({
          name,
          currentRoomID: waitingRoom.roomID,
        });
      else
        visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
          currentRoomID: waitingRoom.roomID,
        });

      if (previousRoomID && previousRoomID !== waitingRoom.roomID) {
        await WardDAO.updateOccupancy(previousRoomID, false);
        await broadcastRoomOccupancyUpdate(previousRoomID);
      }

      const incrementResult = await WardDAO.updateOccupancy(
        waitingRoom.roomID,
        true,
      );
      await broadcastRoomOccupancyUpdate(waitingRoom.roomID);
      console.log(
        `[Check-in] Room full - sent to waiting area ${waitingRoom.roomID}:`,
        incrementResult,
      );

      return res.status(409).json({
        error: "room_full",
        message: `Can't check-in visitor "${name}" - ${room.roomName} is at capacity. Visitor has been sent to the Waiting Area.`,
        waitingRoomId: waitingRoom.roomID,
        waitingRoomName: waitingRoom.roomName,
        queued: true,
      });
    }

    //Private photograpy session blocking logic
    try {
      //incoming visitor has a private session?
      let isIncomingPrivate = false;
      if (appointmentId) {
        const apptData = await executeQuery(
          `SELECT appointmentType FROM appointments WHERE appointmentID = ?`,
          [appointmentId],
        );
        //checks if appointment type includes either private or photography if so then it is a zoo private session so visitor can be sent to waiting area if cage isn't empty
        const appointmentType = apptData?.[0]?.appointmentType || "";
        isIncomingPrivate =
          appointmentType.toLowerCase().includes("private") ||
          appointmentType.toLowerCase().includes("photography");
      }

      //Case 1: Private session visitor trying to enter occupied cage
      //they need the cage to be empty for their private session
      if (isIncomingPrivate && room.currentOccupancy > 0) {
<<<<<<< HEAD
=======
        console.log(
          `[Check-in] Private session visitor "${name}" cannot enter ${room.roomName} - cage occupied (${room.currentOccupancy}/${room.maxOccupancy})`,
        );

>>>>>>> b27289c66473acd35b1af24849fa5837d429fcdf
        const waitingRooms = await executeQuery(
          `SELECT roomID, roomName FROM room WHERE roomName = ? LIMIT 1`,
          [WAITING_AREA_NAME],
        );

        if (!waitingRooms || waitingRooms.length === 0) {
          return res.status(409).json({
            error: "waiting_area_missing",
            message: `Can't check-in private session visitor "${name}" - cage is occupied and waiting area not found.`,
          });
        }

        const waitingRoom = waitingRooms[0];
        let visitor = existingVisitor;
        if (!visitor)
          visitor = await VisitorDAO.createVisitor({
            name,
            currentRoomID: waitingRoom.roomID,
            isPrivate: 1,
          });
        else
          visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
            currentRoomID: waitingRoom.roomID,
          });

        if (previousRoomID && previousRoomID !== waitingRoom.roomID) {
          await WardDAO.updateOccupancy(previousRoomID, false);
          await broadcastRoomOccupancyUpdate(previousRoomID);
        }

        await WardDAO.updateOccupancy(waitingRoom.roomID, true);
        await broadcastRoomOccupancyUpdate(waitingRoom.roomID);

        return res.status(409).json({
          error: "private_session_needs_empty",
          message: `Can't check-in visitor "${name}" - private session requires empty cage but ${room.roomName} has ${room.currentOccupancy} visitor(s). Visitor has been sent to the Waiting Area.`,
          waitingRoomId: waitingRoom.roomID,
          waitingRoomName: waitingRoom.roomName,
          queued: true,
        });
      }

      //Case 2: ANY visitor trying to enter cage with active private session
      //they need to wait for the private session to be over
      const privateVisitorInRoom = await executeQuery(
        `SELECT v.visitorID, v.name FROM visitors v
         WHERE v.currentRoomID = ? AND v.isPrivate = 1
         LIMIT 1`,
        [roomId],
      );

      if (privateVisitorInRoom && privateVisitorInRoom.length > 0) {
<<<<<<< HEAD
=======
        console.log(
          `[Check-in] Private session in progress at ${room.roomName} (visitor: ${privateVisitorInRoom[0].name}), routing "${name}" to waiting area`,
        );

>>>>>>> b27289c66473acd35b1af24849fa5837d429fcdf
        const waitingRooms = await executeQuery(
          `SELECT roomID, roomName FROM room WHERE roomName = ? LIMIT 1`,
          [WAITING_AREA_NAME],
        );

        if (!waitingRooms || waitingRooms.length === 0) {
          return res.status(409).json({
            error: "waiting_area_missing",
            message: `Can't check-in visitor "${name}" - private session in progress and waiting area not found.`,
          });
        }

        const waitingRoom = waitingRooms[0];
        let visitor = existingVisitor;
        if (!visitor)
          visitor = await VisitorDAO.createVisitor({
            name,
            currentRoomID: waitingRoom.roomID,
            isPrivate: isIncomingPrivate ? 1 : 0,
          });
        else
          visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
            currentRoomID: waitingRoom.roomID,
          });

        if (previousRoomID && previousRoomID !== waitingRoom.roomID) {
          await WardDAO.updateOccupancy(previousRoomID, false);
          await broadcastRoomOccupancyUpdate(previousRoomID);
        }

        await WardDAO.updateOccupancy(waitingRoom.roomID, true);
        await broadcastRoomOccupancyUpdate(waitingRoom.roomID);

        return res.status(409).json({
          error: "private_session",
          message: `Can't check-in visitor "${name}" - a private photography session is in progress at ${room.roomName}. Visitor has been sent to the Waiting Area.`,
          waitingRoomId: waitingRoom.roomID,
          waitingRoomName: waitingRoom.roomName,
          privateVisitor: privateVisitorInRoom[0].name,
          queued: true,
        });
      }
    } catch (privateCheckError) {
      console.error(
        "Error checking private session status:",
        privateCheckError.message,
      );
      // Continue with check-in if we can't verify
    }

    let visitor = existingVisitor;
    if (!visitor)
      // if not a existing visitor
      visitor = await VisitorDAO.createVisitor({ name, currentRoomID: roomId });
    else {
      visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
        currentRoomID: roomId,
      });
    } // set to room id

    // Successful CHECK-IN
    console.log(
      `[Check-in] Visitor updated (normal), visitorID: ${visitor.visitorID}, currentRoomID: ${visitor.currentRoomID}`,
    );
    console.log(`[Check-in] Previous room ID:`, previousRoomID);

    if (previousRoomID && previousRoomID !== roomId) {
      const decrementResult = await WardDAO.updateOccupancy(
        previousRoomID,
        false,
      );
      await broadcastRoomOccupancyUpdate(previousRoomID);
      console.log(
        `[Check-in] Decremented previous room ${previousRoomID}:`,
        decrementResult,
      );
    }

    const incrementResult = await WardDAO.updateOccupancy(roomId, true);
    await broadcastRoomOccupancyUpdate(roomId);
    console.log(
      `[Check-in] Incremented target room ${roomId}:`,
      incrementResult,
    );
    console.log(
      `Logging check-in: Visitor ${visitor.visitorID} (${name}) phone num: ${phoneNumber} with appointmentID: ${appointmentId || "NONE"}`,
    );
    await VisitorDAO.logCheckIn({
      externalId,
      visitorID: visitor.visitorID,
      name,
      phoneNumber,
      roomID: roomId,
      appointmentID: appointmentId,
    });

    //creates working hours entry immediately once an appointment is created
    if (appointmentId) {
      try {
        const appointment = await executeQuery(
          `SELECT appointmentID, staffID, roomID, appointmentType FROM appointments WHERE appointmentID = ?`,
          [appointmentId],
        );

        if (appointment && appointment.length > 0) {
          const app = appointment[0];
          const staffID = app.staffID;

          //difficulty calculated based on occupancy of the cage the zoo keeper is in charge of
          // Otherwise use appointmentType for hospital
          let difficulty = app.appointmentType || "Low"; //default to low

          if (app.roomID) {
            //Zoo session: Calculate difficulty based on cage occupancy
            const roomInfo = await executeQuery(
              `SELECT currentOccupancy, maxOccupancy FROM room WHERE roomID = ?`,
              [app.roomID],
            );

            if (roomInfo && roomInfo.length > 0) {
              const room = roomInfo[0];
              const occupancyRatio = room.currentOccupancy / room.maxOccupancy;

              //≤ 1/3: Low, > 1/3 and ≤ 2/3: Medium, > 2/3: High
              if (occupancyRatio > 2 / 3) {
                difficulty = "High";
              } else if (occupancyRatio > 1 / 3) {
                difficulty = "Medium";
              } else {
                difficulty = "Low";
              }
              console.log(
                `[Zoo Check-in] Cage ${app.roomID} occupancy: ${room.currentOccupancy}/${room.maxOccupancy} (${(occupancyRatio * 100).toFixed(1)}%), difficulty: ${difficulty}`,
              );
            }
          } else {
            //Hospital appointment: Use appointmentType as difficulty
            difficulty = difficulty.trim();
            const validDifficulties = ["Low", "Medium", "High"];
            if (!validDifficulties.includes(difficulty)) {
              console.warn(
                `Invalid difficulty '${difficulty}' from appointment ${appointmentId}, defaulting to 'Low'`,
              );
              difficulty = "Low";
            }
          }

          //create working hours entry
          await WorkingHoursDAO.logWorkingHours({
            staffID,
            visitorID: visitor.visitorID,
            appointmentID: appointmentId,
            checkInTime: new Date().toISOString(),
            checkOutTime: null,
            hoursWorked: 0,
            difficulty,
          });

          //staff is unavailable since they're now treating a patient/session
          await executeStatement(
            `UPDATE staff SET notAvailable = 1 WHERE staffID = ?`,
            [staffID],
          );

          await executeStatement(
            `UPDATE waiting_list SET status = 'completed' WHERE visitorID = ? AND requestedStaffID = ? AND status = 'waiting'`,
            [visitor.visitorID, staffID],
          );
        }
      } catch (whError) {
        console.error(
          "Failed to create working hours entry on check-in:",
          whError.message,
        );
        // Don't throw - allow check-in to succeed
      }
    }

    //if it's a zoo keeper staff ID provided (without appointment), log their working hours
    if (zooKeeperStaffId && !appointmentId) {
      try {
        //calculate difficulty based on room occupancy
        const roomOccInfo = await executeQuery(
          `SELECT currentOccupancy, maxOccupancy FROM room WHERE roomID = ?`,
          [roomId],
        );

        let difficulty = "Low";
        if (roomOccInfo && roomOccInfo.length > 0) {
          const room = roomOccInfo[0];
          const occupancyRatio = room.currentOccupancy / room.maxOccupancy;
          if (occupancyRatio > 2 / 3) {
            difficulty = "High";
          } else if (occupancyRatio > 1 / 3) {
            difficulty = "Medium";
          }
          console.log(
            `[Zoo Keeper Check-in] Cage ${roomId} occupancy: ${room.currentOccupancy}/${room.maxOccupancy}, difficulty: ${difficulty}`,
          );
        }

        //creates working hours entry for zoo keeper
        await WorkingHoursDAO.logWorkingHours({
          staffID: zooKeeperStaffId,
          visitorID: visitor.visitorID,
          appointmentID: null,
          checkInTime: new Date().toISOString(),
          checkOutTime: null,
          hoursWorked: 0,
          difficulty,
        });

        //updates zoo keeper's currentRoomID so dynamic difficulty updates will find them
        await executeStatement(
          `UPDATE staff SET currentRoomID = ? WHERE staffID = ?`,
          [roomId, zooKeeperStaffId],
        );

        console.log(
          `[Zoo Keeper Check-in] Created working hours entry for staff ${zooKeeperStaffId}, assigned to room ${roomId}`,
        );
      } catch (zkError) {
        console.error(
          "Failed to create zoo keeper working hours entry:",
          zkError.message,
        );
      }
    }

    //updates difficulty for ALL active staff working hours in this room
    //to ensure that difficulty increases as more visitors enter the cage
    try {
      const roomOccupancy = await executeQuery(
        `SELECT currentOccupancy, maxOccupancy FROM room WHERE roomID = ?`,
        [roomId],
      );

      if (roomOccupancy && roomOccupancy.length > 0) {
        const occ = roomOccupancy[0];
        const occupancyRatio = occ.currentOccupancy / occ.maxOccupancy;

        // Calculate difficulty: ≤1/3 Low, >1/3 and ≤2/3 Medium, >2/3 High
        let newDifficulty = "Low";
        if (occupancyRatio > 2 / 3) {
          newDifficulty = "High";
        } else if (occupancyRatio > 1 / 3) {
          newDifficulty = "Medium";
        }

        // Find all active working hours entries for staff working in this room
        // This includes: 1) staff with appointments in this room, 2) zoo keepers assigned to this room (no appointment)
        const activeStaffEntries = await executeQuery(
          `SELECT wh.logID, wh.staffID, wh.difficulty
           FROM workingHoursLog wh
           JOIN appointments a ON wh.appointmentID = a.appointmentID
           WHERE a.roomID = ? AND wh.checkOutTime IS NULL
           UNION
           SELECT wh.logID, wh.staffID, wh.difficulty
           FROM workingHoursLog wh
           JOIN staff s ON wh.staffID = s.staffID
           WHERE s.currentRoomID = ? AND wh.appointmentID IS NULL AND wh.checkOutTime IS NULL`,
          [roomId, roomId],
        );

        if (activeStaffEntries && activeStaffEntries.length > 0) {
          for (const entry of activeStaffEntries) {
            if (entry.difficulty !== newDifficulty) {
              await executeStatement(
                `UPDATE workingHoursLog SET difficulty = ? WHERE logID = ?`,
                [newDifficulty, entry.logID],
              );
              console.log(
                `[Dynamic Difficulty] Updated staff ${entry.staffID} difficulty from ${entry.difficulty} to ${newDifficulty} (room ${roomId}: ${occ.currentOccupancy}/${occ.maxOccupancy})`,
              );
            }
          }
        }
      }
    } catch (difficultyError) {
      console.error(
        "Failed to update dynamic difficulty:",
        difficultyError.message,
      );
      // Don't throw - allow check-in to succeed
    }

    // Zoo domain: Track working hours for staff assigned to cages
    // Check if there's staff assigned to this room/cage and start their working hours
    try {
      // Find staff assigned to this cage
      const cageStaff = await executeQuery(
        `SELECT staffID, name FROM staff WHERE currentRoomID = ?`,
        [roomId],
      );

      if (cageStaff && cageStaff.length > 0) {
        // Get room occupancy to calculate difficulty
        const roomInfo = await executeQuery(
          `SELECT roomID, currentOccupancy, maxOccupancy FROM room WHERE roomID = ?`,
          [roomId],
        );

        if (roomInfo && roomInfo.length > 0) {
          const room = roomInfo[0];
          const occupancyRatio = room.currentOccupancy / room.maxOccupancy;

          // Calculate difficulty based on occupancy
          // ≤ 1/3: Low, > 1/3 and ≤ 2/3: Medium, > 2/3: High
          let difficulty = "Low";
          if (occupancyRatio > 2 / 3) {
            difficulty = "High";
          } else if (occupancyRatio > 1 / 3) {
            difficulty = "Medium";
          }

          console.log(
            `[Zoo Check-in] Room ${roomId} occupancy: ${room.currentOccupancy}/${room.maxOccupancy} (${(occupancyRatio * 100).toFixed(1)}%), difficulty: ${difficulty}`,
          );

          // For each staff member assigned to this cage, start or update working hours
          for (const staff of cageStaff) {
            // Check if staff already has an active working hours entry for this cage
            const activeEntry = await executeQuery(
              `SELECT logID, difficulty FROM workingHoursLog 
               WHERE staffID = ? AND checkOutTime IS NULL 
               ORDER BY checkInTime DESC LIMIT 1`,
              [staff.staffID],
            );

            if (activeEntry && activeEntry.length > 0) {
              // Update existing entry's difficulty if occupancy changed
              if (activeEntry[0].difficulty !== difficulty) {
                await executeStatement(
                  `UPDATE workingHoursLog SET difficulty = ? WHERE logID = ?`,
                  [difficulty, activeEntry[0].logID],
                );
                console.log(
                  `[Zoo Check-in] Updated difficulty for staff ${staff.staffID} to ${difficulty}`,
                );
              }
            } else {
              // Create new working hours entry for this staff
              await WorkingHoursDAO.logWorkingHours({
                staffID: staff.staffID,
                visitorID: visitor.visitorID,
                appointmentID: appointmentId || null,
                checkInTime: new Date().toISOString(),
                checkOutTime: null,
                hoursWorked: 0,
                difficulty,
              });
              console.log(
                `[Zoo Check-in] Started working hours for staff ${staff.name} (${staff.staffID}) at cage ${roomId}, difficulty: ${difficulty}`,
              );
            }
          }
        }
      }
    } catch (zooError) {
      console.error(
        "Failed to track zoo working hours on check-in:",
        zooError.message,
      );
      // Don't throw - allow check-in to succeed
    }

    return res.json({ visitorID: visitor.visitorID });
  } catch (error) {
    console.error("Error on visitor check-in:", error);
    return res
      .status(500)
      .json({ error: "Internal error on visitor check-in" });
  }
});

app.post("/api/visitors/check-out", async (req, res) => {
  try {
    const { id, name, logId, visitorId } = req.body || {};
    const externalId = id;
    const parsedLogId = Number(logId);
    const parsedVisitorId = Number(visitorId);
    if (Number.isFinite(parsedLogId) && parsedLogId > 0) {
      const rows = await executeQuery(
        `SELECT logID, visitorID, roomID, checkInTime, appointmentID
         FROM visitor_logs
         WHERE logID = ?
         LIMIT 1`,
        [parsedLogId],
      );
      if (!rows || rows.length === 0) {
        return res.status(404).json({ error: "Log not found" });
      }
      const log = rows[0];
      const checkInTime = log.checkInTime
        ? new Date(log.checkInTime).getTime()
        : null;
      const checkOutTime = new Date();
      const duration = checkInTime
        ? Math.max(0, Math.round((checkOutTime.getTime() - checkInTime) / 1000))
        : null;

      await executeStatement(
        `UPDATE visitor_logs
         SET checkOutTime = ?, duration = ?
         WHERE logID = ?`,
        [checkOutTime.toISOString(), duration, log.logID],
      );

      if (Number.isFinite(log.visitorID)) {
        await VisitorDAO.checkOut(log.visitorID);
      }

      if (log.roomID) {
        const decrementResult = await WardDAO.updateOccupancy(
          log.roomID,
          false,
        );
        await broadcastRoomOccupancyUpdate(log.roomID);
        console.log(
          `[Check-out] Decremented occupancy for room ${log.roomID}:`,
          decrementResult,
        );
      }

      return res.json({ success: true });
    }
    console.log("ID: ", id, "Name:", name);
    if (!name && !id)
      return res.status(400).json({ error: "external id or name is required" });

    let visitor = null;
    let visitorFromLog = null;

    // First try to find visitor in active visitors table
    if (name) {
      visitor = await VisitorDAO.getVisitorByName(name);
    }

    // If not found in visitors table, look in visitor_logs for active check-in
    if (!visitor && name) {
      const logs = await executeQuery(
        `SELECT visitorID, visitorName, roomID FROM visitor_logs 
         WHERE visitorName = ? AND checkOutTime IS NULL 
         ORDER BY logID DESC LIMIT 1`,
        [name],
      );

      if (logs && logs.length > 0) {
        visitorFromLog = logs[0];
        console.log("Found visitor in logs:", visitorFromLog);
      } else {
        // Check if they were already checked out
        const checkedOutLogs = await executeQuery(
          `SELECT visitorID, visitorName, checkOutTime FROM visitor_logs 
           WHERE visitorName = ? 
           ORDER BY logID DESC LIMIT 1`,
          [name],
        );

        if (
          checkedOutLogs &&
          checkedOutLogs.length > 0 &&
          checkedOutLogs[0].checkOutTime
        ) {
          console.log(
            `Visitor ${name} was already checked out at ${checkedOutLogs[0].checkOutTime}`,
          );
          return res.status(400).json({
            error: "Visitor already checked out",
            message: `${name} was already checked out`,
          });
        }
      }
    }

    // If visitor not found in either table, return error
    if (!visitor && !visitorFromLog) {
      console.log(
        `Visitor not found in visitors or logs - ID: ${id}, Name: ${name}`,
      );
      return res.status(404).json({ error: "Visitor not found" });
    }

    // Use visitor from table if available, otherwise from log
    const visitorID = visitor ? visitor.visitorID : visitorFromLog.visitorID;
    const visitorName = visitor ? visitor.name : visitorFromLog.visitorName;
    const previousRoomID = visitor
      ? visitor.currentRoomID
      : visitorFromLog.roomID;

    console.log("Checking out visitor - ID:", visitorID, "Name:", visitorName);

    // Only call checkOut on VisitorDAO if visitor exists in visitors table
    if (visitor) {
      await VisitorDAO.checkOut(visitorID);
    }

    //gets the check-in log to retrieve appointment and check-in time
    const checkInLog = await executeQuery(
      `SELECT logID, appointmentID, checkInTime FROM visitor_logs 
       WHERE visitorID = ? AND checkOutTime IS NULL 
       ORDER BY logID DESC LIMIT 1`,
      [visitorID],
    );

    const checkOutResult = await VisitorDAO.logCheckOut({
      externalId: externalId,
      visitorID: visitorID,
    });

    if (checkOutResult) {
      console.log("Checkout successful");
    }

    // Decrement room occupancy if there was a previous room
    if (previousRoomID) {
      const decrementResult = await WardDAO.updateOccupancy(
        previousRoomID,
        false,
      );
      await broadcastRoomOccupancyUpdate(previousRoomID);
      console.log(
        `Decremented occupancy for room ${previousRoomID}:`,
        decrementResult,
      );
    }

    // Log working hours if we have an appointment
    if (checkInLog && checkInLog.length > 0) {
      const log = checkInLog[0];
      const appointmentID = log.appointmentID;
      const checkInTime = new Date(log.checkInTime);
      const checkOutTime = new Date();

      console.log(
        `Check-out: Found check-in log with appointmentID: ${appointmentID || "NONE"}`,
      );

      if (appointmentID) {
        // Get appointment details to find staff and difficulty
        const appointment = await executeQuery(
          `SELECT appointmentID, staffID, appointmentType FROM appointments WHERE appointmentID = ?`,
          [appointmentID],
        );

        if (appointmentID) {
          // Calculate hours worked
          const hoursWorked =
            (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);

          // First try to find active working hours entry directly by appointmentID
          // This works even if the appointment record was deleted
          try {
            const activeEntryByAppt = await executeQuery(
              `SELECT logID, staffID FROM workingHoursLog 
               WHERE appointmentID = ? AND checkOutTime IS NULL 
               ORDER BY checkInTime DESC LIMIT 1`,
              [appointmentID],
            );

            if (activeEntryByAppt && activeEntryByAppt.length > 0) {
              const activeEntry = activeEntryByAppt[0];
              const staffID = activeEntry.staffID;

              console.log(
                `Found active working hours entry directly: logID=${activeEntry.logID}, staffID=${staffID}`,
              );

              await WorkingHoursDAO.updateWorkingHours(
                activeEntry.logID,
                checkOutTime.toISOString(),
                Math.max(0, hoursWorked),
              );
              console.log(
                `Working hours completed: Staff ${staffID} worked ${hoursWorked.toFixed(2)} hours`,
              );

              // Check if staff has any other in-progress appointments/visitors
              const otherActiveEntries = await executeQuery(
                `SELECT COUNT(*) as count FROM workingHoursLog 
                 WHERE staffID = ? AND checkOutTime IS NULL`,
                [staffID],
              );

              // Only mark as available if no other active work sessions
              if (
                otherActiveEntries &&
                otherActiveEntries.length > 0 &&
                otherActiveEntries[0].count === 0
              ) {
                await executeStatement(
                  `UPDATE staff SET notAvailable = 0 WHERE staffID = ?`,
                  [staffID],
                );
                console.log(`Staff ${staffID} marked as available`);
              } else {
                console.log(
                  `Staff ${staffID} still has ${otherActiveEntries && otherActiveEntries.length > 0 ? otherActiveEntries[0].count : "unknown"} other active sessions`,
                );
              }
            } else {
              console.log(
                `No active working hours entry found for appointment ${appointmentID}`,
              );
            }
          } catch (whError) {
            console.error(
              `Failed to update working hours for appointment ${appointmentID}:`,
              whError.message,
            );
            // Don't throw - allow check-out to succeed even if working hours update fails
          }
        } else {
          console.log(
            `No appointment found for appointmentID: ${appointmentID}`,
          );
        }

        // Zoo domain: Check if cage occupancy is now 0 and stop working hours for assigned staff
        try {
          const roomInfo = await executeQuery(
            `SELECT roomID, roomName, currentOccupancy, maxOccupancy FROM room WHERE roomID = ?`,
            [previousRoomID],
          );

          if (roomInfo && roomInfo.length > 0) {
            const room = roomInfo[0];
            console.log(
              `[Zoo Check-out] Room ${previousRoomID} (${room.roomName}) occupancy now: ${room.currentOccupancy}/${room.maxOccupancy}`,
            );

            if (room.currentOccupancy === 0) {
              // Find staff assigned to this cage
              const cageStaff = await executeQuery(
                `SELECT staffID, name FROM staff WHERE currentRoomID = ?`,
                [previousRoomID],
              );

              if (cageStaff && cageStaff.length > 0) {
                const checkOutTime = new Date();

                for (const staff of cageStaff) {
                  // Find and close their active working hours entry
                  const activeEntries = await executeQuery(
                    `SELECT logID, checkInTime FROM workingHoursLog 
                     WHERE staffID = ? AND checkOutTime IS NULL 
                     ORDER BY checkInTime DESC`,
                    [staff.staffID],
                  );

                  if (activeEntries && activeEntries.length > 0) {
                    for (const entry of activeEntries) {
                      const checkInTime = new Date(entry.checkInTime);
                      const hoursWorked =
                        (checkOutTime.getTime() - checkInTime.getTime()) /
                        (1000 * 60 * 60);

                      await WorkingHoursDAO.updateWorkingHours(
                        entry.logID,
                        checkOutTime.toISOString(),
                        Math.max(0, hoursWorked),
                      );
                      console.log(
                        `[Zoo Check-out] Stopped working hours for staff ${staff.name} (${staff.staffID}), worked ${hoursWorked.toFixed(2)} hours`,
                      );
                    }
                  }
                }
              }
            } else {
              // Occupancy > 0: Update difficulty for staff based on new occupancy
              const cageStaff = await executeQuery(
                `SELECT staffID FROM staff WHERE currentRoomID = ?`,
                [previousRoomID],
              );

              if (cageStaff && cageStaff.length > 0) {
                const occupancyRatio =
                  room.currentOccupancy / room.maxOccupancy;
                let difficulty = "Low";
                if (occupancyRatio > 2 / 3) {
                  difficulty = "High";
                } else if (occupancyRatio > 1 / 3) {
                  difficulty = "Medium";
                }

                for (const staff of cageStaff) {
                  await executeStatement(
                    `UPDATE workingHoursLog SET difficulty = ? 
                     WHERE staffID = ? AND checkOutTime IS NULL`,
                    [difficulty, staff.staffID],
                  );
                }
                console.log(
                  `[Zoo Check-out] Updated difficulty to ${difficulty} for cage ${previousRoomID} staff (occupancy: ${(occupancyRatio * 100).toFixed(1)}%)`,
                );
              }
            }
          }
        } catch (zooError) {
          console.error(
            "Failed to handle zoo working hours on check-out:",
            zooError.message,
          );
          // Don't throw - allow check-out to succeed
        }
      }
    } else {
      console.log(`Check-out: No check-in log found for visitor ${visitorID}`);
    }

    if (previousRoomID) {
      const result = await WardDAO.updateOccupancy(previousRoomID, false);
      if (!result.updated) {
        console.warn(
          `Failed to update occupancy for roomID ${previousRoomID} on visitor check-out: ${result.reason}`,
        );
      }
    }

    return res.json({ success: true });
  } catch (error) {
    console.error("Error on visitor check-out:", error);
    return res
      .status(500)
      .json({ error: "Internal error on visitor check-out" });
  }
});
// Working Hours
app.get("/api/working-hours/today", async (req, res) => {
  try {
    const todayWorkingHours = await WorkingHoursDAO.getTodayWorkingHours();

    // Update staff availability based on in-progress status
    for (const staff of todayWorkingHours) {
      const notAvailable = staff.inProgress ? 1 : 0;
      await executeStatement(
        `UPDATE staff SET notAvailable = ? WHERE staffID = ?`,
        [notAvailable, staff.staffID],
      );
    }

    res.json(todayWorkingHours);
  } catch (error) {
    console.error("Error fetching today's working hours:", error);
    res.status(500).json({ error: "Failed to fetch today's working hours" });
  }
});

// Debug endpoint to see all working hours
app.get("/api/working-hours/all", async (req, res) => {
  try {
    const allWorkingHours = await WorkingHoursDAO.getAllWorkingHours();
    res.json(allWorkingHours);
  } catch (error) {
    console.error("Error fetching all working hours:", error);
    res.status(500).json({ error: "Failed to fetch all working hours" });
  }
});
