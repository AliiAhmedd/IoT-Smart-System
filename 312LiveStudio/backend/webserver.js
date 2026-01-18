"use strict";
const express = require('express');
const cors = require('cors');
const { initializeDatabase } = require('./db/db');
const { 
  MapDAO, 
  WardDAO, 
  StaffDAO, 
  VisitorDAO, 
  WaitingListDAO, 
  LocationDAO 
} = require('./db/dao');

const app = express();
app.use(cors())
app.use(express.json());
const hostname = '127.0.0.1';
const port = 3000;
app.listen(port,hostname,()=>{
    console.log(`Server running at http://${hostname}:${port}/`);
})

app.post('/api/getMapLayout',(req,res)=>{
    try{
        // get from DB
    }
    catch (err) {
        console.log("Error on Get Map Layout");
    }   
});

app.get('/api/testServer',(req,res)=>{
    try {
        res.end("Server up!")
    } catch (error) {
        res.end("Error found: ",error);
    }
})
app.post('/api/roomEntered',(req,res)=>{
    try {
        const staffID = req.body.staffID;
        const roomID = req.body.roomID;
        console.log(staffID," entered ",roomID);
        // add to db
        res.end("Success Entry Logged");
    } catch (error) {
        res.status(500).json({error:"Internal Error on logging Entry"});
    }
})

app.get('/api/currentOccupancy',(req,res)=>{
    try{
        // Server holds which room currently in?
        // store in current occupancy table
    }
    catch (err) {
        console.log("Error on Current Occupancy");
    }
})
app.post('/api/saveMapLayout',async (req,res)=>{
    
    try{
        const rows = req.body.rows;
        const cols = req.body.cols;
        const mapName = req.body.mapName;
        if (!mapName || typeof mapName !== 'string') {
             return res.status(400).json({ error: 'Map name is required' });
        }
        if (!Number.isInteger(rows) || rows <= 0) {
            return res.status(400).json({ error: 'rows must be a positive integer' });
        }
        if (!Number.isInteger(cols) || cols <= 0) {
            return res.status(400).json({ error: 'cols must be a positive integer' });
        }
        if (!Array.isArray(rooms)) {
            return res.status(400).json({ error: 'rooms must be an array' });
        }

        const mapID = await MapDAO.createMap({
            mapName: mapName.trim(),
            rows: rows,
            columns: cols
        })
        const rooms = req.body.rooms; // comes through as array of JSON obj
        if(Array.isArray(rooms)){
            // valid arr
            rooms.forEach(async element => {
                // breakdown and insert 
                if(!element.roomName || typeof element.roomName !== 'string'){
                    return res.status(400).json({ error: 'Invalid room name' });
                }
                if(!Array.isArray(element.roomSquares)){
                    return res.status(400).json({ error: 'Invalid room squares' });
                }
                if(!Number.isInteger(element.maxOccupancy) || element.maxOccupancy < 0){
                    return res.status(400).json({ error: 'Invalid max occupancy' });
                }
                const positionJSON = JSON.stringify(element.roomSquares);
                await WardDAO.createWard({
                    mapID:mapID,
                    roomName: element.roomName,
                    position: positionJSON,
                    maxOccupancy: element.maxOccupancy,
                    currentOccupancy: element.currentOccupancy,
                    numberOfNurses: element.numberOfNurses
                })
            });
            res.status(201).json({ message: 'Map and rooms saved successfully', mapID: mapID });

        }

    }
    catch (err) {
        console.log("Error on Save Map Layout: ",err);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
})

app.post('/api/loadMapLayout',async (req,res)=>{
    try{
        const mapID = req.body.mapID;
        const mapDetails = await MapDAO.getMapById(mapID);
        const wardRows = await MapDAO.getWardsByMap(mapID);
        const wards = wardRows.map(row => ({
            id: row.roomID,
            name: row.roomName,
            capacity: {
                max: row.maxOccupancy,
                current: row.currentOccupancy
            },
            position: JSON.parse(row.position),
            nurses: row.numberOfNurses
    }));
        res.json({
            mapName: mapDetails.mapName,
            rows: mapDetails.rows,
            columns: mapDetails.columns,
            wards,
        })
    }
    catch (err) {
        console.log("Error on Load Map Layout");
    }
})

app.post('/api/roomTemperature',async (req,res)=>{
    try{
        const roomID = req.body.roomID;
        const temperature = req.body.temperature;
        // store in database
        await WardDAO.logRoomTemperature(roomID, temperature);
    }
    catch (err) {
        console.log("Error on Room Temperature");
    }
});
app.get('/api/alarmStatus',(req,res)=>{
    try {
        // get from DB
        // check when last alarm was.
    } catch (error) {
        console.log("Error on Alarm Status");
    }
});
app.post('/api/patientAlarm',async (req,res)=>{
    try {
        const roomID = req.body.roomID;
        console.log("Patient Alarm activated in room: ",roomID);
        const roomInfo = WardDAO.getWardById(roomID);
        console.log("Room: ",roomInfo.roomName);
    } catch (error) {
        
    }
    });