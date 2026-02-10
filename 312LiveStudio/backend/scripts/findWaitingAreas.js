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
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

async function removeAllWaitingAreasExceptLargest() {
  try {
    await initializeDatabase();
    
    // Get all waiting areas
    const rooms = await executeQuery(
      "SELECT roomID, roomName FROM room WHERE LOWER(roomName) LIKE '%waiting area%' ORDER BY roomID DESC"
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
    
    console.log(`Keeping waiting area with ID: ${largestRoomID}`);
    console.log(`Deleting ${roomsToDelete.length} waiting area(s):`);
    
    // Delete each room except the largest
    for (const room of roomsToDelete) {
      console.log(`  Deleting ID: ${room.roomID}, Name: ${room.roomName}`);
      await executeStatement("DELETE FROM room WHERE roomID = ?", [room.roomID]);
    }
    
    console.log(`Successfully removed ${roomsToDelete.length} waiting area(s).`);
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

findWaitingAreas();
//removeAllWaitingAreasExceptLargest();


