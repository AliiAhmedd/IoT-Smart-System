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
    
    if (rooms.length === 0) {
      console.log("No waiting areas found.");
      process.exit(0);
      return;
    }
    
    if (rooms.length === 1) {
      console.log(`Only one waiting area exists (ID: ${rooms[0].roomID}). Nothing to delete.`);
      process.exit(0);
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
        const result = await executeStatement(
          "UPDATE visitors SET currentRoomID = ? WHERE currentRoomID = ?",
          [largestRoomID, room.roomID]
        );
        console.log(`  Moved ${result?.changes || 0} visitors from room ${room.roomID} to room ${largestRoomID}`);
      }
    }
    
    // Update visitor logs
    console.log("\nUpdating visitor logs...");
    for (const room of roomsToDelete) {
      const result = await executeStatement(
        "UPDATE visitor_logs SET roomID = ? WHERE roomID = ?",
        [largestRoomID, room.roomID]
      );
      if (result?.changes > 0) {
        console.log(`  Updated ${result.changes} log entries from room ${room.roomID} to room ${largestRoomID}`);
      }
    }
    
    // Delete each room except the largest
    console.log("\nDeleting rooms...");
    for (const room of roomsToDelete) {
      await executeStatement("DELETE FROM room WHERE roomID = ?", [room.roomID]);
      console.log(`  Deleted room ${room.roomID}`);
    }
    
    console.log(`\nSuccessfully consolidated to waiting area ${largestRoomID}!`);
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

async function main() {
  await findWaitingAreas();
  await removeAllWaitingAreasExceptLargest();
}

main();
