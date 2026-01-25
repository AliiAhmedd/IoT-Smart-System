"use strict";
const express = require("express");
const cors = require("cors");
const { initializeDatabase, executeQuery } = require("./db/db");
const WebSocket = require("ws");
const wss = new WebSocket.Server({ noServer: true });
wss.on("connection", (ws) => {
    console.log("New WebSocket Connection Established");
    ws.on("error", console.error);

    ws.on("message", function message(data) {
        console.log("received: %s", data);
    });

    ws.send(JSON.stringify({ message: "Something" }));
});

function broadcastAlarm(roomID, roomName) {
    console.log("Broadcasting ALARM to all clients on room:", roomID);
    console.log("Total Clients Connected: ", wss.clients.size);
    wss.clients.forEach(function each(client) {
        console.log("Entering client loop");
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: "ALARM", roomID, roomName }));
            console.log("Sent ALARM to clients on room:", roomID);
        }
    });
}
function broadcastStaffInOut(staffID, roomID, action) {
    // action = IN or OUT
    wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(
                JSON.stringify({ type: "STAFF_IN_OUT", staffID, roomID, action }),
            );
        }
    });
}
// Im gonna send them ALARM
// Staff Room Entered
// Staff Left Room. -> Scan in/Out

wss.on("error", console.error);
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
const hostname = "0.0.0.0";
const port = 3000;
const server = app.listen(port, hostname, () => {
    console.log(`Server running at http://${hostname}:${port}/`);
});

app.get("/api/debug/maps", async (req, res) => {
    try {
        const maps = await MapDAO.DebugGetAllMaps();
        res.json(maps);
    } catch (error) {
        res.status(500).json({ error: "Failed to load maps for debug" });
    }
});
app.get("/api/debug/wards", async (req, res) => {
    try {
        const wards = await WardDAO.debugGetAllWards();
        res.json(wards);
    } catch (error) {
        res.status(500).json({ error: "Failed to load wards for debug" });
    }
});

app.get("/api/debug/maps", async (req, res) => {
    try {
        const maps = await MapDAO.DebugGetAllMaps();
        res.json(maps);
    } catch (error) {
        res.status(500).json({ error: "Failed to load maps for debug" });
    }
});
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
app.post("/api/roomEntered", (req, res) => {
    try {
        const staffID = req.body.staffID;
        const roomID = req.body.closestRouter;
        console.log(staffID, " entered ", roomID);

        broadCastStaffInOut(staffID, roomID, "IN");
        // add to db
        res.end("Success Entry Logged");
    } catch (error) {
        res.status(500).json({ error: "Internal Error on logging Entry" });
    }
});

app.get("/api/currentOccupancy", (req, res) => {
    try {
        // Server holds which room currently in?
        // store in current occupancy table
    } catch (err) {
        console.log("Error on Current Occupancy");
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
app.post("/api/saveMapLayout", async (req, res) => {
    try {
        const branchName = req.body.branchName;
        const rows = req.body.rows;
        const cols = req.body.columns;
        const mapName = req.body.mapName;
        const rooms = req.body.rooms; // comes through as array of JSON obj
        console.log("Saving Map Layout for branch: ", branchName);
        console.log("Map Name: ", mapName, " Rows: ", rows, " Cols: ", cols);

        if (!branchName || typeof branchName !== "string") {
            return res.status(400).json({ error: "Branch name is required" });
        }
        if (!mapName || typeof mapName !== "string") {
            return res.status(400).json({ error: "Map name is required" });
        }
        if (!Number.isInteger(rows) || rows <= 0) {
            return res.status(400).json({ error: "rows must be a positive integer" });
        }
        if (!Number.isInteger(cols) || cols <= 0) {
            return res.status(400).json({ error: "cols must be a positive integer" });
        }
        if (!Array.isArray(rooms)) {
            return res.status(400).json({ error: "rooms must be an array" });
        }

        const map = await MapDAO.createMap({
            mapName: mapName.trim(),
            rows: rows,
            columns: cols,
            branchName: branchName.trim(),
        });
        const mapID = map.mapID;
        console.log(mapID);
        if (Array.isArray(rooms)) {
            // valid arr
            rooms.forEach(async (element) => {
                // breakdown and insert
                /* if (!element.name || typeof element.name !== 'string') {
                            return res.status(400).json({ error: 'Invalid room name' });
                        }
                        if (!Array.isArray(element.cells)) {
                            return res.status(400).json({ error: 'Invalid room squares' });
                        }
                        if (!Number.isInteger(element.maxCapacity) || element.maxCapacity < 0) {
                            return res.status(400).json({ error: 'Invalid max occupancy' });
                        } */
                const positionJSON = JSON.stringify(element.cells);
                console.log(
                    "Room Name: ",
                    element.name,
                    " Position: ",
                    positionJSON,
                    " Max Occupancy: ",
                    element.maxCapacity,
                );
                await WardDAO.createWard({
                    mapID: mapID ? mapID : 0,
                    roomName: element.name,
                    position: positionJSON,
                    maxOccupancy: element.maxCapacity,
                    currentOccupancy: element.currentOccupancy || 0,
                    numberOfNurses: element.nurses || 0,
                });
            });
            console.log("All rooms processed");
            res
                .status(201)
                .json({ message: "Map and rooms saved successfully", mapID: mapID });
        }
    } catch (err) {
        console.log("Error on Save Map Layout: ", err);
        return res.status(500).json({ error: "Save Map Error Error" });
    }
});

app.post("/api/loadMapLayout", async (req, res) => {
    try {
        const mapID = req.body.mapID;
        const branchName = req.body.branchName;
        let mapDetails = null;
        if (branchName) {
            mapDetails = await MapDAO.getLatestMapByBranch(branchName);
        } else if (mapID) {
            mapDetails = await MapDAO.getMapById(mapID);
        }

        if (!mapDetails) {
            return res.json({
                mapName: null,
                rows: 0,
                columns: 0,
                wards: [],
            });
        }

        const wardRows = await MapDAO.getWardsByMap(mapDetails.mapID);
        console.log("Loaded Map Details: ", mapDetails);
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
        console.log("Loaded Wards: ", wards);
        res.json({
            mapName: mapDetails.mapName,
            rows: mapDetails.rows,
            columns: mapDetails.columns,
            wards,
        });
    } catch (err) {
        console.log("Error on Load Map Layout: ", err);
    }
});


app.get("/api/roomTemperature/:roomID", async (req, res) => {
    try {
        const roomID = Number(req.params.roomID);
        if (Number.isNaN(roomID)) {
            return res.status(400).json({ error: "Invalid roomID" });
        }

        const latestTemp = await WardDAO.getLatestTemperature(roomID);
        return res.json({ roomID, temperature: latestTemp });
    } catch (error) {
        console.log("Error fetching room temperature", error);
        return res.status(500).json({ error: "Failed to fetch room temperature" });
    }
});
app.get("/api/alarmStatus", (req, res) => {
    try {
        // get from DB
        // check when last alarm was.
    } catch (error) {
        console.log("Error on Alarm Status");
    }
});

app.get("/api/staff", async (req, res) => {
    try {
        const staff = await StaffDAO.getAllStaff();
        res.json(staff);
    } catch (error) {
        res.status(500).json({ error: "Failed to load staff" });
    }
});

app.post("/api/staff/assignBranch", async (req, res) => {
    try {
        const { email, branchName, name, staffType } = req.body;
        if (!email || typeof email !== "string") {
            return res.status(400).json({ error: "Email is required" });
        }
        if (!branchName || typeof branchName !== "string") {
            return res.status(400).json({ error: "Branch name is required" });
        }

        const existing = await StaffDAO.getStaffByEmail(email);
        if (existing) {
            const updated = await StaffDAO.updateStaff(existing.staffID, {
                branchName,
            });
            return res.json(updated);
        }

        if (!name || typeof name !== "string") {
            return res
                .status(400)
                .json({ error: "Name is required to create staff" });
        }
        if (!staffType || typeof staffType !== "string") {
            return res
                .status(400)
                .json({ error: "Staff type is required to create staff" });
        }

        const created = await StaffDAO.createStaff({
            email,
            name,
            staffType,
            branchName,
        });
        console.log("All rooms processed");
        res
            .status(201)
            .json({ message: "Map and rooms saved successfully", mapID: mapID });
    } catch (err) {
        console.log("Error on Save Map Layout: ", err);
        return res.status(500).json({ error: "Save Map Error Error" });
    }
});

app.post("/api/loadMapLayout", async (req, res) => {
    try {
        const mapID = req.body.mapID;
        const branchName = req.body.branchName;
        let mapDetails = null;
        if (branchName) {
            mapDetails = await MapDAO.getLatestMapByBranch(branchName);
        } else if (mapID) {
            mapDetails = await MapDAO.getMapById(mapID);
        }

        if (!mapDetails) {
            return res.json({
                mapName: null,
                rows: 0,
                columns: 0,
                wards: [],
            });
        }

        const wardRows = await MapDAO.getWardsByMap(mapDetails.mapID);
        console.log("Loaded Map Details: ", mapDetails);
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
        console.log("Loaded Wards: ", wards);
        res.json({
            mapName: mapDetails.mapName,
            rows: mapDetails.rows,
            columns: mapDetails.columns,
            wards,
        });
    } catch (err) {
        console.log("Error on Load Map Layout: ", err);
    }
});

app.post("/api/roomTemperature", async (req, res) => {
    try {
        const roomID = req.body.roomID;
        const temperature = req.body.temperature;
        const humidity = req.body.humidity;

        // store in database
        console.log("Room ID: ", roomID, " Temperature: ", temperature, "Humidity", humidity);
        res.end("Room Temperature Logged");
        await WardDAO.logRoomTemperature(roomID, temperature);
    } catch (err) {
        console.log("Error on Room Temperature");
    }
});
app.get("/api/alarmStatus", (req, res) => {
    try {
        // get from DB
        // check when last alarm was.
    } catch (error) {
        console.log("Error on Alarm Status");
    }
});
app.post("/api/patientAlarm", async (req, res) => {
    try {
        const roomID = req.body.roomID;
        console.log("Patient Alarm activated in room: ", roomID);
        const roomInfo = await WardDAO.getWardById(roomID);
        console.log(roomInfo.roomName);

        broadCastAlarm(roomID, roomInfo.roomName);

        res.status(200).json({
            success: true,
            roomInfo,
        });
    } catch (error) {
        res.status(500).json({ error: "Internal server error" });
    }
});

app.get("/api/staff", async (req, res) => {
    try {
        const staff = await StaffDAO.getAllStaff();
        res.json(staff);
    } catch (error) {
        res.status(500).json({ error: "Failed to load staff" });
    }
});

app.post("/api/staff/assignBranch", async (req, res) => {
    try {
        const { email, branchName, name, staffType } = req.body;
        if (!email || typeof email !== "string") {
            return res.status(400).json({ error: "Email is required" });
        }
        if (!branchName || typeof branchName !== "string") {
            return res.status(400).json({ error: "Branch name is required" });
        }

        const existing = await StaffDAO.getStaffByEmail(email);
        if (existing) {
            const updated = await StaffDAO.updateStaff(existing.staffID, {
                branchName,
            });
            return res.json(updated);
        }

        if (!name || typeof name !== "string") {
            return res
                .status(400)
                .json({ error: "Name is required to create staff" });
        }
        if (!staffType || typeof staffType !== "string") {
            return res
                .status(400)
                .json({ error: "Staff type is required to create staff" });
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
server.on("upgrade", (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
    });
});

//visitors API
app.get("/api/visitors/active", async (req, res) => {
    try {
        const visitors = await VisitorDAO.getActiveVisitors();
        return res.json(visitors);
    } catch (error) {
        console.error("Error fetching active visitors:", error);
        return res.status(500).json({ error: "Failed to fetch active visitors" });
    }
});

app.post("/api/visitors/sync", async (req, res) => {
    try {
        const { visitors } = req.body || {};
        if (!Array.isArray(visitors)) {
            return res.status(400).json({ error: "visitors array is required" });
        }

        for (const visitor of visitors) {
            console.log("Loaded Visitor:");
            console.log(JSON.stringify(visitor, null, 2));

            const existing = await VisitorDAO.getVisitorByName(visitor.name);
            if (existing) {
                //update existing visitor
                await VisitorDAO.updateVisitor(existing.visitorID, {
                    currentRoomID: visitor.roomId,
                });
            } else {
                //create new visitor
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

app.get("/api/visitors/logs", async (req, res) => {
    try {
        // get request to get last 100 visitor logs. This is required since visitor logs can be large which is why we limit to last 100
        const logs = await executeQuery(
            "SELECT * FROM visitor_logs ORDER BY checkInTime DESC LIMIT 100",
        );
        return res.json(logs);
    } catch (error) {
        console.error("Error fetching visitor logs:", error);
        return res.status(500).json({ error: "Failed to fetch visitor logs" });
    }
});

app.post("/api/visitors/check-in", async (req, res) => {
    try {
        const { id: externalId, name, phoneNumber, roomId } = req.body || {};
        if (!name || !roomId) {
            return res.status(400).json({ error: "name and roomId are required" });
        }

        //find existing visitor by name, else create
        let visitor = await VisitorDAO.getVisitorByName(name);
        if (!visitor) {
            visitor = await VisitorDAO.createVisitor({ name, currentRoomID: roomId });
        } else {
            visitor = await VisitorDAO.updateVisitor(visitor.visitorID, {
                currentRoomID: roomId,
            });
        }

        //update occupancy for room and log check-in
        await WardDAO.updateOccupancy(roomId, true);
        await VisitorDAO.logCheckIn({
            externalId,
            visitorID: visitor.visitorID,
            name,
            phoneNumber,
            roomID: roomId,
        });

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
        const { id: externalId, name } = req.body || {};
        if (!name && !externalId) {
            return res.status(400).json({ error: "external id or name is required" });
        }

        let visitor = null;
        if (name) {
            visitor = await VisitorDAO.getVisitorByName(name);
        }

        if (visitor) {
            const previousRoomID = visitor.currentRoomID;
            if (previousRoomID) {
                await WardDAO.updateOccupancy(previousRoomID, false);
            }
            await VisitorDAO.checkOut(visitor.visitorID);
            await VisitorDAO.logCheckOut({
                externalId,
                visitorID: visitor.visitorID,
            });
        } else {
            // Only log by externalId if visitor row not found
            await VisitorDAO.logCheckOut({ externalId, visitorID: null });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Error on visitor check-out:", error);
        return res
            .status(500)
            .json({ error: "Internal error on visitor check-out" });
    }
});
