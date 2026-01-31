const { executeQuery, executeStatement } = require("../db");

class WorkingHoursDAO {
  static async logWorkingHours(data) {
    const {
      staffID,
      visitorID,
      appointmentID,
      checkInTime,
      checkOutTime,
      hoursWorked,
      difficulty = "Low",
    } = data;

    if (!staffID || !visitorID || !checkInTime) {
      return { success: false, error: "Missing required fields" };
    }

    try {
      const result = await executeStatement(
        `INSERT INTO workingHoursLog (staffID, visitorID, appointmentID, checkInTime, checkOutTime, hoursWorked, difficulty)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          staffID,
          visitorID,
          appointmentID || null,
          checkInTime,
          checkOutTime || null,
          hoursWorked || 0,
          difficulty,
        ]
      );

      console.log(
        `✅ Working hours entry created: Staff ${staffID} - ${checkOutTime ? 'Completed' : 'In Progress'} (${difficulty} difficulty)`
      );

      return { success: true, logID: result.lastID };
    } catch (error) {
      console.error("Error logging working hours:", error);
      return { success: false, error: error.message };
    }
  }

  static async updateWorkingHours(logID, checkOutTime, hoursWorked) {
    try {
      await executeStatement(
        `UPDATE workingHoursLog 
         SET checkOutTime = ?, hoursWorked = ? 
         WHERE logID = ?`,
        [checkOutTime, hoursWorked, logID]
      );

      console.log(`✅ Working hours entry ${logID} updated: ${hoursWorked.toFixed(2)} hours`);
      return { success: true };
    } catch (error) {
      console.error("Error updating working hours:", error);
      return { success: false, error: error.message };
    }
  }

  static async findActiveEntry(staffID, appointmentID) {
    try {
      const result = await executeQuery(
        `SELECT logID FROM workingHoursLog 
         WHERE staffID = ? AND appointmentID = ? AND checkOutTime IS NULL 
         ORDER BY checkInTime DESC LIMIT 1`,
        [staffID, appointmentID]
      );
      return result && result.length > 0 ? result[0] : null;
    } catch (error) {
      console.error("Error finding active entry:", error);
      return null;
    }
  }

  static async getTodayWorkingHours() {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayISO = today.toISOString();

      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowISO = tomorrow.toISOString();

      const query = `
        SELECT 
          wh.staffID,
          s.name as staffName,
          wh.checkInTime,
          wh.checkOutTime,
          wh.hoursWorked,
          wh.difficulty
        FROM workingHoursLog wh
        JOIN staff s ON wh.staffID = s.staffID
        WHERE wh.checkInTime >= ? AND wh.checkInTime < ?
        ORDER BY wh.checkInTime DESC
      `;

      const rows = await executeQuery(query, [todayISO, tomorrowISO]);
      
      // Group by staff and aggregate
      const staffMap = new Map();
      const now = new Date();
      
      rows.forEach(row => {
        if (!staffMap.has(row.staffID)) {
          staffMap.set(row.staffID, {
            staffID: row.staffID,
            staffName: row.staffName,
            totalHours: 0,
            lowCount: 0,
            mediumCount: 0,
            highCount: 0,
            inProgress: false
          });
        }
        
        const staff = staffMap.get(row.staffID);
        
        // Calculate hours (completed or in-progress)
        let hours = row.hoursWorked || 0;
        if (!row.checkOutTime && row.checkInTime) {
          // In progress - calculate elapsed time
          const elapsed = (now.getTime() - new Date(row.checkInTime).getTime()) / (1000 * 60 * 60);
          hours = Math.max(0, elapsed);
          staff.inProgress = true;
        }
        
        staff.totalHours += hours;
        const minutes = Math.max(0, hours * 60);
        
        // Count by difficulty (minutes)
        if (row.difficulty === 'Low') staff.lowCount += minutes;
        else if (row.difficulty === 'Medium') staff.mediumCount += minutes;
        else if (row.difficulty === 'High') staff.highCount += minutes;
      });
      
      const result = Array.from(staffMap.values());
      return result;
    } catch (error) {
      console.error("Error fetching today's working hours:", error);
      return [];
    }
  }
}

module.exports = WorkingHoursDAO;
