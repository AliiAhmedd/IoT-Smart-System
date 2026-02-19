const { executeQuery, executeStatement } = require("../db");

class AnimalTypeDAO {
  static async createAnimalType({ name, minSafeTemperature, maxSafeTemperature }) {
    const now = new Date().toISOString();
    const result = await executeStatement(
      `
      INSERT INTO animal_types (name, minSafeTemperature, maxSafeTemperature, createdAt)
      VALUES (?, ?, ?, ?)
      `,
      [name, minSafeTemperature, maxSafeTemperature, now],
    );

    const rows = await executeQuery(
      `
      SELECT id, name, minSafeTemperature, maxSafeTemperature, createdAt
      FROM animal_types
      WHERE id = ?
      LIMIT 1
      `,
      [result.lastInsertRowId],
    );
    return rows.length ? rows[0] : null;
  }

  static async listAnimalTypes() {
    return await executeQuery(
      `
      SELECT id, name, minSafeTemperature, maxSafeTemperature, createdAt
      FROM animal_types
      ORDER BY LOWER(TRIM(name)) ASC
      `,
    );
  }

  static async getAnimalRangeForRoom(roomID) {
    const rows = await executeQuery(
      `
      SELECT
        r.roomID,
        r.roomName,
        r.animalTypeId,
        a.name as animalName,
        a.minSafeTemperature,
        a.maxSafeTemperature
      FROM room r
      LEFT JOIN animal_types a ON a.id = r.animalTypeId
      WHERE r.roomID = ?
      LIMIT 1
      `,
      [roomID],
    );

    return rows.length ? rows[0] : null;
  }
}

module.exports = AnimalTypeDAO;
