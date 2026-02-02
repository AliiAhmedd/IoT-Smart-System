"use strict";
const express = require("express");
const cors = require("cors");
const { initializeDatabase, executeQuery } = require("./db/db");
const WebSocket = require("ws");
const {
    MapDAO,
    WardDAO,
    StaffDAO,
    VisitorDAO,
    WaitingListDAO,
    LocationDAO,
} = require("./db/dao");

const app = express();
app.use(cors());
app.use(express.json());

initializeDatabase().catch((error) => {
    console.error("Database initialization failed:", error);
});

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
  if(!map) return [];
  const cols = map.columns;

  const alarmRoom = await RoomDAO.getRoomById(roomID);
  if (!alarmRoom) return [];

  const staff = await StaffDAO.getAllStaff();
  const activeStaff = staff.filter(s => s.currentRoomID != null); // in a room / active

  const roomIDs = [...new Set(activeStaff.map(s => s.currentRoomID))]; // unique room ids
  const rooms = await RoomDAO.getRoomsByIds(roomIDs);

  const roomMap = new Map();
  rooms.forEach(r => roomMap.set(r.roomID, r));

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

  return ranked
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3);
}





/// Websocket Setup
const hostname = "0.0.0.0";
const port = 3000;
const server = app.listen(port, hostname, () => {
    console.log(`Server running at http://${hostname}:${port}/`);
});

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
    const closestStaff = await getClosestStaffToAlarm(roomID);
    //const DEBUGcloestStaff = [{staffID:1,name:"John Doe",currentRoomID:5,staffType:"Nurse",distance:2}]; // DEBUG
    console.log("Closest Staff to Alarm: ", closestStaff);
    console.log("Total Clients Connected: ", wss.clients.size);
    wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: "ALARM", roomID, roomName, closestStaff:closestStaff }));
            console.log("Sent ALARM to clients on room:", roomID);
        }
    });
}

function broadcastStaffInOut(staffID, roomID, action) {
    wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(
                JSON.stringify({ type: "STAFF_IN_OUT", staffID, roomID, action })
            );
        }
    });
}

wss.on("error", console.error);

server.on("upgrade", (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
    });
});

// ------------------------
// API Endpoints
// ------------------------

// Debug / Test
app.get("/api/debug/wards", async (req, res) => {
    try {
        const wards = await WardDAO.debugGetAllWards();
        res.json(wards);
    } catch (error) {
        res.status(500).json({ error: "Failed to load wards for debug" });
    }
});

app.get("/api/testServer", (req, res) => {
    try {
        console.log("Test Server Endpoint Hit");
        broadcastAlarm(5);
        console.log("Sent Alarm Broadcast");
        res.end("Server up!");
    } catch (error) {
        res.end("Error found: ", error);
    }
});

// Rooms & Map
app.post("/api/saveMapLayout", async (req, res) => {
    try {
        const { branchName, rows, columns: cols, mapName, rooms } = req.body;
        if (!branchName || typeof branchName !== "string") {
            return res.status(400).json({ error: "Branch name is required" });
        }
        if (!mapName || typeof mapName !== "string") {
            return res.status(400).json({ error: "Map name is required" });
        }
        if (!Number.isInteger(rows) || rows <= 0) {
            return res.status(400).json({ error: "rows must be positive integer" });
        }
        if (!Number.isInteger(cols) || cols <= 0) {
            return res.status(400).json({ error: "columns must be positive integer" });
        }
        if (!Array.isArray(rooms)) {
            return res.status(400).json({ error: "rooms must be an array" });
        }

        const map = await MapDAO.createMap({
            mapName: mapName.trim(),
            rows,
            columns: cols,
            branchName: branchName.trim(),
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
            });
        }

        console.log("All rooms processed");
        res.status(201).json({ message: "Map and rooms saved successfully", mapID });
    } catch (err) {
        console.log("Error on Save Map Layout: ", err);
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

// Room Temperature
app.get("/api/roomTemperature/:roomID", async (req, res) => {
    try {
        const roomID = Number(req.params.roomID);
        if (Number.isNaN(roomID)) return res.status(400).json({ error: "Invalid roomID" });

        const latestTemp = await WardDAO.getLatestTemperature(roomID);
        return res.json({ roomID, temperature: latestTemp });
    } catch (error) {
        console.log("Error fetching room temperature", error);
        return res.status(500).json({ error: "Failed to fetch room temperature" });
    }
});

app.post("/api/roomTemperature", async (req, res) => {
    try {
        const { roomID, temperature, humidity } = req.body;
        console.log("Room ID: ", roomID, " Temperature: ", temperature, "Humidity", humidity);
        await WardDAO.logRoomTemperature(roomID, temperature);
        res.end("Room Temperature Logged");
    } catch (err) {
        console.log("Error on Room Temperature", err);
        res.status(500).json({ error: "Failed to log room temperature" });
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
app.post("/api/addStaffSensor",async (req,res)=>{
    try {
        const staffName = req.body;
        console.log("Staff name using (WEBSERVER) : ",staffName);
        if (!staffName){
            return res.status(400).json({ error: "Staff name is required" });
        }
        const staffID = await StaffDAO.createStaffSensor(staffName);
        console.log("Created: ",staffID);
        res.status(201).json({ staffID: staffID });

    } catch (error) {
        console.error("WEBSERVER: Failed to add staff sensor",error);
        res.status(500).json({ error: "Failed to add staff sensor" });
    }
})
app.post("/api/addStaff", async(req,res)=>{
    try {
        const staffName = req.body.name;
        const email = req.body.email;
        const staffType = req.body.staffType;
        if (!staffName || !email || !staffType){
            return res.status(400).json({error: "required fields missing"});
        }
        const staffID = await StaffDAO.createStaff({name:staffName,email:email,staffType:staffType});
        console.log("Added staff on server with ID: ",staffID);
        res.status(201).json({staffID:staffID});
        console.log("Adding Staff on server. Values: ",)
    } catch (error) {
        console.error("Failed to add staff on server: ",error);
        res.status(500).json({error:`Failed to add staff on server: ${error} `});
    }
})
app.post("/api/staff/assignBranch", async (req, res) => {
    try {
        const { email, branchName, name, staffType } = req.body;
        if (!email || !branchName || !name || !staffType) {
            return res.status(400).json({ error: "Required fields missing" });
        }

        const existing = await StaffDAO.getStaffByEmail(email);
        if (existing) {
            const updated = await StaffDAO.updateStaff(existing.staffID, { branchName });
            return res.json(updated);
        }

        const created = await StaffDAO.createStaff({ email, name, staffType, branchName });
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

    if (!Number.isInteger(staffID) || staffID <= 0) { // check if ID valid
      return res.status(400).json({ error: "STAFF_ID_INVALID" });
    }
    if (!staffType || typeof staffType !== "string") { // check if type valid
      return res.status(400).json({ error: "STAFF_TYPE_REQUIRED" });
    }

    const updated = await StaffDAO.updateStaffType(staffID, staffType); // call DAO to update DB
    if (!updated) return res.status(404).json({ error: "STAFF_NOT_FOUND" });

    return res.json({ updated: true, staffID, staffType });
  } catch (err) {
    console.error("PATCH /api/staff/:staffID/type failed:", err);
    return res.status(500).json({ error: "FAILED_TO_UPDATE_STAFF_TYPE" });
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
app.post("/api/visitors/clear-logs",async (req,res)=>{
    try {
        console.log("Clearing visitor logs");
        await VisitorDAO.clearVisitorLogs();
        res.json({success:true});
    } catch (error) {
        console.error("Error clearing visitor logs:", error);
        return res.status(500).json({ error: "Failed to clear visitor logs" });
    }
})
app.post("/api/visitors/sync", async (req, res) => {
    try {
        const { visitors } = req.body || {};
        if (!Array.isArray(visitors)) return res.status(400).json({ error: "visitors array is required" });

        for (const visitor of visitors) {
            const existing = await VisitorDAO.getVisitorByName(visitor.name);
            if (existing) {
                await VisitorDAO.updateVisitor(existing.visitorID, { currentRoomID: visitor.roomId });
            } else {
                await VisitorDAO.createVisitor({ name: visitor.name, currentRoomID: visitor.roomId });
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


app.post("/api/roomEntered", (req, res) => {
    try {
        const staffID = req.body.staffID
        let roomID = Number(req.body.closestRouter)
        console.log(staffID, "Entered: ", roomID)

        switch (roomID) {
            case 1:
                roomID = 44
                break;
            case 2:
                roomID = 43
                break;
            case 3:
                roomID = 42
                break;
            case 4:
                roomID = 40
                break;
            case 5:
                roomID = 41
                break;
            case 6:
                roomID = 45
                break;

            default:
                break;
        }

        broadcastStaffInOut(staffID, roomID, "IN")

    } catch (error) {
        res.send(500).json({ error: "Internal Error on loggin entry" })
    }

})

app.get("/api/visitors/logs", async (req, res) => {
    try {
        const logs = await executeQuery("SELECT * FROM visitor_logs ORDER BY checkInTime DESC LIMIT 100");
        return res.json(logs);
    } catch (error) {
        console.error("Error fetching visitor logs:", error);
        return res.status(500).json({ error: "Failed to fetch visitor logs" });
    }
});

app.post("/api/visitors/check-in", async (req, res) => {
    try {
        const { id: externalId, name, phoneNumber, roomId } = req.body || {};
        if (!name || !roomId) return res.status(400).json({ error: "name and roomId are required" });

        let visitor = await VisitorDAO.getVisitorByName(name);
        if (!visitor) visitor = await VisitorDAO.createVisitor({ name, currentRoomID: roomId });
        else visitor = await VisitorDAO.updateVisitor(visitor.visitorID, { currentRoomID: roomId });

        await WardDAO.updateOccupancy(roomId, true);
        await VisitorDAO.logCheckIn({ externalId, visitorID: visitor.visitorID, name, phoneNumber, roomID: roomId });

        return res.json({ visitorID: visitor.visitorID });
    } catch (error) {
        console.error("Error on visitor check-in:", error);
        return res.status(500).json({ error: "Internal error on visitor check-in" });
    }
});

app.post("/api/visitors/check-out", async (req, res) => {
    try {
        const { id: externalId, name } = req.body || {};
        if (!name && !externalId) return res.status(400).json({ error: "external id or name is required" });

        let visitor = null;
        if (name) visitor = await VisitorDAO.getVisitorByName(name);

        if (visitor) {
            const previousRoomID = visitor.currentRoomID;
            await VisitorDAO.checkOut(visitor.visitorID);
            await VisitorDAO.logCheckOut({ externalId, visitorID: visitor.visitorID });
            if (previousRoomID){
                const result = await WardDAO.updateOccupancy(previousRoomID, false);
                if (!result.updated) {
                    console.warn(`Failed to update occupancy for roomID ${previousRoomID} on visitor check-out: ${result.reason}`);
                }
            } 
        } else {
            await VisitorDAO.logCheckOut({ externalId, visitorID: null });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Error on visitor check-out:", error);
        return res.status(500).json({ error: "Internal error on visitor check-out" });
    }
});

