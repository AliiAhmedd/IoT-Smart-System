const { executeQuery, executeStatement } = require("../db");

class BranchDAO {
  static async getAllBranches() {
    const rows = await executeQuery(
      "SELECT name FROM branches ORDER BY name COLLATE NOCASE",
    );
    return rows.map((row) => row.name);
  }

  static async addBranch(name) {
    const trimmed = String(name || "").trim();
    if (!trimmed) {
      throw new Error("Branch name is required");
    }

    return executeStatement(
      "INSERT OR IGNORE INTO branches (name, createdAt) VALUES (?, ?)",
      [trimmed, new Date().toISOString()],
    );
  }
}

module.exports = BranchDAO;
