const { initializeDatabase, executeStatement } = require("../db/db");

async function clearVisitors() {
  try {
    await initializeDatabase();
    const result = await executeStatement("DELETE FROM visitors");
    await executeStatement("DELETE FROM sqlite_sequence WHERE name = 'visitors'");
    console.log(`Removed ${result?.changes ?? 0} visitor records.`);
    process.exit(0);
  } catch (error) {
    console.error("Failed to clear visitors:", error);
    process.exit(1);
  }
}

clearVisitors();
