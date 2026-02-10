const { initializeDatabase, executeStatement } = require("../db/db");

async function clearStaff() {
  try {
    await initializeDatabase();
    const result = await executeStatement("DELETE FROM staff");
    await executeStatement("DELETE FROM sqlite_sequence WHERE name = 'staff'");
    console.log(`Removed ${result?.changes ?? 0} staff records.`);
    process.exit(0);
  } catch (error) {
    console.error("Failed to clear staff:", error);
    process.exit(1);
  }
}

clearStaff();
