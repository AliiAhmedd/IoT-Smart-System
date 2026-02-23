const { executeQuery, executeStatement } = require("../db");

class AlertLogDAO {
  static async logAlert({
    alertType,
    status = null,
    code,
    meaning,
    description,
    roomID = null,
    roomName = null,
    createdAt = null,
  }) {
    const timestamp = createdAt || new Date().toISOString();
    const result = await executeStatement(
      `
      INSERT INTO alert_logs (
        alertType,
        status,
        code,
        meaning,
        description,
        roomID,
        roomName,
        createdAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        alertType,
        status,
        code,
        meaning,
        description,
        roomID,
        roomName,
        timestamp,
      ],
    );

    const rows = await executeQuery(
      `
      SELECT *
      FROM alert_logs
      WHERE logID = ?
      LIMIT 1
      `,
      [result.lastInsertRowId],
    );

    return rows.length ? rows[0] : null;
  }

  static async getAlertLogs({ limit = 100, roomId = null, days = null }) {
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 2000);
    const hasDaysFilter = Number.isFinite(Number(days)) && Number(days) > 0;
    const safeDays = hasDaysFilter ? Math.min(Math.max(Number(days), 1), 90) : null;
    const cutoffIso = hasDaysFilter
      ? new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const parsedRoomId =
      roomId !== undefined && roomId !== null && roomId !== ""
        ? Number(roomId)
        : null;
    const safeRoomId = Number.isFinite(parsedRoomId) ? parsedRoomId : null;

    return await executeQuery(
      `
      SELECT
        logID,
        alertType,
        status,
        code,
        meaning,
        description,
        roomID,
        roomName,
        createdAt
      FROM alert_logs
      WHERE (? IS NULL OR roomID = ?)
        AND (? IS NULL OR datetime(createdAt) >= datetime(?))
      ORDER BY datetime(createdAt) DESC
      LIMIT ?
      `,
      [safeRoomId, safeRoomId, cutoffIso, cutoffIso, safeLimit],
    );
  }

  static async clearAlertLogs() {
    await executeStatement("DELETE FROM alert_logs", []);
  }
}

module.exports = AlertLogDAO;
