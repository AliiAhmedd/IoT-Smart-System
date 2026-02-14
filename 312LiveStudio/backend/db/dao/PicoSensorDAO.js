const { executeQuery, executeStatement } = require("../db");

class PicoSensorDAO {
  static async logReading({
    roomID,
    humidity,
    pressure,
    soundLevel,
    lightR,
    lightG,
    lightB,
    lightC,
    createdAt,
  }) {
    const sql = `
      INSERT INTO pico_sensor_logs (
        roomID,
        humidity,
        pressure,
        soundLevel,
        lightR,
        lightG,
        lightB,
        lightC,
        createdAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    await executeStatement(sql, [
      roomID,
      humidity,
      pressure,
      soundLevel,
      lightR,
      lightG,
      lightB,
      lightC,
      createdAt,
    ]);
  }

  static async getBucketedReadings({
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
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.humidity
          END
        ) as humidity,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.pressure
          END
        ) as pressure,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.soundLevel
          END
        ) as soundLevel,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.lightR
          END
        ) as lightR,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.lightG
          END
        ) as lightG,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.lightB
          END
        ) as lightB,
        AVG(
          CASE
            WHEN (? IS NULL OR LOWER(TRIM(m.branchName)) = LOWER(TRIM(?)))
             AND (? IS NULL OR r.roomID = ?)
            THEN p.lightC
          END
        ) as lightC
      FROM buckets
      LEFT JOIN pico_sensor_logs p
        ON datetime(p.createdAt) >= datetime(ts)
       AND datetime(p.createdAt) < datetime(ts, ?)
      LEFT JOIN room r ON p.roomID = r.roomID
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
        branchName,
        branchName,
        roomId,
        roomId,
        branchName,
        branchName,
        roomId,
        roomId,
        branchName,
        branchName,
        roomId,
        roomId,
        branchName,
        branchName,
        roomId,
        roomId,
        branchName,
        branchName,
        roomId,
        roomId,
        branchName,
        branchName,
        roomId,
        roomId,
        step,
      ],
    );
  }
}

module.exports = PicoSensorDAO;
