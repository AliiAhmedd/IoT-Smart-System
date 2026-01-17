"use strict";
import cors from 'cors';
import express from 'express';
import { MapDAO } from './db/dao';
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
app.post('api/saveMapLayout',async (req,res)=>{
    
    try{
        const rows = req.body.rows;
        const cols = req.body.cols;
        const mapName = req.body.mapName;
        const mapID = await MapDAO.createMap({
            mapName: mapName,
            rows: rows,
            columns: cols
        })
        const rooms = req.body.rooms; // comes through as array of JSON obj
        if(Array.isArray(rooms)){
            // valid arr
            rooms.forEach(element => {
                // breakdown and insert 
                createWard({
                    mapID:mapID,
                    roomName: element.roomName,
                    position: element.roomSquares,
                    maxOccupancy: element.maxOccupancy,
                    currentOccupancy: element.currentOccupancy,
                    numberOfNurses: element.numberOfNurses
                })
            });
        }

    }
    catch (err) {
        console.log("Error on Save Map Layout");
    }
})

app.post('api/loadMapLayout',async (req,res)=>{
    try{
        const mapID = req.body.mapID;
        const mapDetails = await MapDAO.getMapById(mapID);
        const wards = await WardDAO.getWardsByMapId(mapID);
        res.json({
            mapDetails: mapDetails,
            wards: wards,
        })
    }
    catch (err) {
        console.log("Error on Load Map Layout");
    }
})
