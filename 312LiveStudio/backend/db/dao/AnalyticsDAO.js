const { executeQuery } = require("../db");

class AnalyticsDAO {
  static async getOccupancyBuckets({
    startIso,
    bucketCount,
    step,
    branchName = null,
    roomId = null,
  }) {
    return await executeQuery(
      `
      WITH RECURSIVE buckets(ts, n) AS (
        SELECT datetime(?) as ts, 1 as n
        UNION ALL
        SELECT datetime(ts, ?), n + 1 FROM buckets WHERE n < ?
      )
      SELECT
        ts as timestamp,
        COUNT(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR v.roomID = ?)
            THEN v.logID
          END
        ) as occupancy
      FROM buckets
      LEFT JOIN visitor_logs v
        ON datetime(v.checkInTime, 'localtime') < datetime(ts, ?)
       AND (v.checkOutTime IS NULL OR datetime(v.checkOutTime, 'localtime') >= ts)
      LEFT JOIN room r ON v.roomID = r.roomID
      LEFT JOIN maps m ON r.mapID = m.mapID
      GROUP BY ts
      ORDER BY ts ASC
      `,
      [
        startIso,
        step,
        bucketCount,
        branchName,
        branchName,
        roomId,
        roomId,
        step,
      ],
    );
  }
  static async getDailyVisitorCounts(days = 14) {
    const since = `-${days} days`;
    return await executeQuery(
      `
      SELECT date(checkInTime) as day, COUNT(*) as count
      FROM visitor_logs
      WHERE checkInTime IS NOT NULL
        AND date(checkInTime) >= date('now', ?)
      GROUP BY day
      ORDER BY day ASC
    `,
      [since],
    );
  }

  static async getPeakVisitorHour(days = 14) {
    const since = `-${days} days`;
    const rows = await executeQuery(
      `
      SELECT strftime('%H', checkInTime) as hour, COUNT(*) as count
      FROM visitor_logs
      WHERE checkInTime IS NOT NULL
        AND date(checkInTime) >= date('now', ?)
      GROUP BY hour
      ORDER BY count DESC, hour ASC
      LIMIT 1
    `,
      [since],
    );
    return rows.length ? rows[0] : null;
  }

  static async getVisitDurationStats(days = 14) {
    const since = `-${days} days`;
    const overallRows = await executeQuery(
      `
      SELECT AVG((julianday(checkOutTime) - julianday(checkInTime)) * 24 * 60) as avgMinutes
      FROM visitor_logs
      WHERE checkInTime IS NOT NULL
        AND checkOutTime IS NOT NULL
        AND date(checkInTime) >= date('now', ?)
    `,
      [since],
    );
    const byRoom = await executeQuery(
      `
      SELECT v.roomID as roomID, r.roomName as roomName,
             AVG((julianday(v.checkOutTime) - julianday(v.checkInTime)) * 24 * 60) as avgMinutes,
             COUNT(*) as visits
      FROM visitor_logs v
      LEFT JOIN room r ON v.roomID = r.roomID
      WHERE v.checkInTime IS NOT NULL
        AND v.checkOutTime IS NOT NULL
        AND date(v.checkInTime) >= date('now', ?)
      GROUP BY v.roomID
      ORDER BY avgMinutes DESC
    `,
      [since],
    );

    return {
      overallAvgMinutes: overallRows.length ? overallRows[0].avgMinutes : null,
      byRoom,
    };
  }

  static async getOccupancyTrends(days = 14) {
    const since = `-${days} days`;
    const dailyRoomCounts = await executeQuery(
      `
      SELECT date(v.checkInTime) as day,
             v.roomID as roomID,
             r.roomName as roomName,
             COUNT(*) as visits
      FROM visitor_logs v
      LEFT JOIN room r ON v.roomID = r.roomID
      WHERE v.checkInTime IS NOT NULL
        AND date(v.checkInTime) >= date('now', ?)
      GROUP BY day, v.roomID
      ORDER BY day DESC, visits DESC
    `,
      [since],
    );

    const roomTotals = await executeQuery(
      `
      SELECT v.roomID as roomID, r.roomName as roomName, COUNT(*) as visits
      FROM visitor_logs v
      LEFT JOIN room r ON v.roomID = r.roomID
      WHERE v.checkInTime IS NOT NULL
        AND date(v.checkInTime) >= date('now', ?)
      GROUP BY v.roomID
      ORDER BY visits DESC
    `,
      [since],
    );

    return { dailyRoomCounts, roomTotals };
  }
}

module.exports = AnalyticsDAO;
