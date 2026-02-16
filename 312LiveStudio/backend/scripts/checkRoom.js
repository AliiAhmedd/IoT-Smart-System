const { initializeDatabase, executeQuery } = require("../db/db");

async function checkRoom(roomID) {
  try {
    await initializeDatabase();
    
    const room = await executeQuery(
      "SELECT roomID, roomName, currentOccupancy, maxOccupancy FROM room WHERE roomID = ?",
      [roomID]
    );
    
    if (!room || room.length === 0) {
      console.log(`Room ${roomID} not found`);
      process.exit(0);
      return;
    }
    
    console.log("\nRoom Info:");
    console.log(`  ID: ${room[0].roomID}`);
    console.log(`  Name: ${room[0].roomName}`);
    console.log(`  Current Occupancy: ${room[0].currentOccupancy}`);
    console.log(`  Max Occupancy: ${room[0].maxOccupancy}`);
    
    const visitors = await executeQuery(
      "SELECT visitorID, name, currentRoomID, isActive FROM visitors WHERE currentRoomID = ? AND isActive = 1",
      [roomID]
    );
    
    console.log(`\nActive Visitors in Room ${roomID}: ${visitors.length}`);
    if (visitors.length > 0) {
      visitors.forEach(v => {
        console.log(`  - ${v.name} (ID: ${v.visitorID})`);
      });
    }
    
    process.exit(0);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

const roomID = process.argv[2] || 111;
checkRoom(parseInt(roomID));
