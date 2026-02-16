const { initializeDatabase, executeQuery, executeStatement } = require("../db/db");

async function findWaitingAreas() {
  try {
    await initializeDatabase();
    const rooms = await executeQuery(
      "SELECT roomID, roomName FROM room WHERE LOWER(roomName) LIKE '%waiting area%'"
    );
    console.log(`Found ${rooms.length} room(s) with 'waiting area' in the name:`);
    rooms.forEach(room => {
      console.log(`  ID: ${room.roomID}, Name: ${room.roomName}`);
    });
    // Don't exit - let the next function run
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

async function removeAllWaitingAreasExceptLargest() {
  try {
    await initializeDatabase();
    
    // Get all waiting areas ordered by ID descending
    const rooms = await executeQuery(
      "SELECT roomID, roomName, currentOccupancy FROM room WHERE LOWER(roomName) LIKE '%waiting area%' ORDER BY roomID DESC"
    );
    
    console.log(`[findWaitingAreas] Found ${rooms.length} waiting areas`);
    
    if (rooms.length === 0) {
      console.log("No waiting areas found.");
      return;
    }
    
    if (rooms.length === 1) {
      console.log(`Only one waiting area exists (ID: ${rooms[0].roomID}). Nothing to delete.`);
      return;
    }
    
    // The first one has the largest roomID (due to DESC order)
    const largestRoomID = rooms[0].roomID;
    const roomsToDelete = rooms.slice(1);
    
    console.log(`\nKeeping waiting area with ID: ${largestRoomID} (highest ID)`);
    console.log(`Deleting ${roomsToDelete.length} waiting area(s):`);
    roomsToDelete.forEach(room => {
      console.log(`  ID: ${room.roomID}, Name: ${room.roomName}, Occupancy: ${room.currentOccupancy}`);
    });
    
    // Move visitors from other waiting areas to the largest one
    console.log("\nMoving visitors to room " + largestRoomID + "...");
    for (const room of roomsToDelete) {
      if (room.currentOccupancy > 0) {
        try {
          const result = await executeStatement(
            "UPDATE visitors SET currentRoomID = ? WHERE currentRoomID = ?",
            [largestRoomID, room.roomID]
          );
          console.log(`  Moved ${result?.changes || 0} visitors from room ${room.roomID} to room ${largestRoomID}`);
        } catch (err) {
          console.error(`  Error moving visitors from room ${room.roomID}:`, err.message);
        }
      }
    }
    
    // Update visitor logs
    console.log("\nUpdating visitor logs...");
    for (const room of roomsToDelete) {
      try {
        const result = await executeStatement(
          "UPDATE visitor_logs SET roomID = ? WHERE roomID = ?",
          [largestRoomID, room.roomID]
        );
        if (result?.changes > 0) {
          console.log(`  Updated ${result.changes} log entries from room ${room.roomID} to room ${largestRoomID}`);
        }
      } catch (err) {
        console.error(`  Error updating logs for room ${room.roomID}:`, err.message);
      }
    }
    
    // Delete each room except the largest
    console.log("\nDeleting rooms...");
    for (const room of roomsToDelete) {
      try {
        await executeStatement("DELETE FROM room WHERE roomID = ?", [room.roomID]);
        console.log(`  Deleted room ${room.roomID}`);
      } catch (err) {
        console.error(`  Error deleting room ${room.roomID}:`, err.message);
      }
    }
    
    console.log(`\nSuccessfully consolidated to waiting area ${largestRoomID}!`);
  } catch (error) {
    console.error("Error in removeAllWaitingAreasExceptLargest:", error);
    throw error;
  }
}

async function main() {
  try {
    await findWaitingAreas();
    await removeAllWaitingAreasExceptLargest();
    console.log("\n✓ Script completed successfully");
    process.exit(0);
  } catch (error) {
    console.error("\n✗ Script failed:", error.message);
    process.exit(1);
  }
}

main();
