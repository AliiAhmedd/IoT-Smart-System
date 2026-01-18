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

const hostname = 'hospital-server';
const port = 3000;
app.listen(port,hostname,()=>{
    console.log(`Server running at http://${hostname}:${port}/`);
})

app.post('api/saveMapLayout',(req,res)=>{
    
    try{
        const rows = req.body.rows;
        const cols = req.body.cols;
        const rooms = req.body.rooms; // comes through as array of JSON obj
        if(Array.isArray(rooms)){
            // valid arr
            rooms.forEach(element => {
                // breakdown and insert
            });
        }

    }
    catch (err) {
        console.log("Error on Save Map Layout");
    }
})