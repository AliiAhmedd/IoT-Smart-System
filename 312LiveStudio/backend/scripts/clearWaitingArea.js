const { initializeDatabase, executeQuery, executeStatement } = require("../db/db");

async function clearWaitingArea() {
  try {
    await initializeDatabase();
    
    // Find the waiting area room
    const waitingRooms = await executeQuery(
      "SELECT roomID, roomName FROM room WHERE LOWER(roomName) LIKE '%waiting area%'"
    );
    
    if (!waitingRooms || waitingRooms.length === 0) {
      console.log("No waiting area found");
      process.exit(0);
      return;
    }
    
    for (const room of waitingRooms) {
      console.log(`\nProcessing waiting area: ${room.roomName} (ID: ${room.roomID})`);
      
      // Get all visitors currently in this waiting area
      const visitors = await executeQuery(
        "SELECT visitorID, name, currentRoomID FROM visitors WHERE currentRoomID = ? AND isActive = 1",
        [room.roomID]
      );
      
      console.log(`Found ${visitors.length} active visitors in this waiting area:`);
      visitors.forEach(v => {
        console.log(`  - ${v.name} (ID: ${v.visitorID})`);
      });
      
      // Remove all visitors from this waiting area
      if (visitors.length > 0) {
        const result = await executeStatement(
          "UPDATE visitors SET currentRoomID = NULL WHERE currentRoomID = ? AND isActive = 1",
          [room.roomID]
        );
        console.log(`Removed ${result?.changes || 0} visitors from waiting area`);
      }
      
      // Always reset the waiting area occupancy to 0
      const resetResult = await executeStatement(
        "UPDATE room SET currentOccupancy = 0 WHERE roomID = ?",
        [room.roomID]
      );
      console.log(`Reset occupancy for waiting area ${room.roomID} to 0`);
    }
    
    console.log("\n✓ Waiting area cleared successfully");
    process.exit(0);
  } catch (error) {
    console.error("✗ Error clearing waiting area:", error.message);
    process.exit(1);
  }
}

clearWaitingArea();
