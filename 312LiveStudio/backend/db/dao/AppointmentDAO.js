const { executeQuery, executeStatement } = require("../db");
const VisitorDAO = require("./VisitorDAO");
const StaffDAO = require("./StaffDAO");

class AppointmentDAO {
  static async listAppointments() {
    return await executeQuery(
      `SELECT a.appointmentID, a.visitorID, a.staffID, a.roomID, a.appointmentDate, a.duration, a.appointmentType, a.status,
              a.startTime, a.endTime,
              v.name as visitorName, s.name as staffName, r.roomName
       FROM appointments a
       LEFT JOIN visitors v ON a.visitorID = v.visitorID
       LEFT JOIN staff s ON a.staffID = s.staffID
       LEFT JOIN room r ON a.roomID = r.roomID
       ORDER BY a.appointmentDate DESC`, 
    );
  }

  static async findVisitor(visitorIdOrName, isPrivate = 0) {
    const trimmed = (visitorIdOrName || "").toString().trim();
    if (!trimmed) {
      throw new Error("Visitor ID or name is required");
    }

    if (/^\d+$/.test(trimmed)) { // Check if it's all digits becasue if so then it has to be an ID
      const visitor = await VisitorDAO.getVisitorById(Number(trimmed));
      if (visitor) {
        return visitor;
      }
    }
    const byName = await VisitorDAO.getVisitorByName(trimmed);
    if (byName) {
      return byName;
    }

    return await VisitorDAO.createVisitor({ name: trimmed, isPrivate });
  }

  static async ensureStaff() { //makes sure that at least one staff member exists in the database.
    const staff = await StaffDAO.getAllStaff();
    if (staff && staff.length > 0) {
      return staff[0];
    }
    return await StaffDAO.createStaff({
      name: "Unassigned",
      staffType: "admin",
    });
  }

  static async findStaff(staffIdOrName) {
    const trimmed = (staffIdOrName || "").toString().trim();
    if (!trimmed) {
      throw new Error("Staff ID or name is required");
    }

    if (/^\d+$/.test(trimmed)) {
      const staff = await StaffDAO.getStaffById(Number(trimmed));
      if (staff) {
        return staff;
      }
    }

    const staffList = await StaffDAO.getAllStaff({});
    const byName = staffList.find(
      (s) => s.name && s.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (byName) {
      return byName;
    }

    return await StaffDAO.createStaff({
      name: trimmed,
      staffType: "admin",
    });
  }

  //finds a room/cage by name for zoo sessions - throws error if not found
  static async findRoom(roomIdOrName) {
    const trimmed = (roomIdOrName || "").toString().trim();
    if (!trimmed) {
      throw new Error("Cage name is required");
    }

    if (/^\d+$/.test(trimmed)) {
      const rooms = await executeQuery(
        `SELECT roomID, roomName FROM room WHERE roomID = ?`,
        [Number(trimmed)]
      );
      if (rooms.length > 0) {
        return rooms[0];
      }
    }

    const byName = await executeQuery(
      `SELECT roomID, roomName FROM room WHERE LOWER(roomName) = LOWER(?)`,
      [trimmed]
    );
    if (byName.length > 0) {
      return byName[0];
    }

    //cage doesn't exist in the map
    throw new Error(`Cage "${trimmed}" does not exist on the map. Please add it to the map first.`);
  }

  static async createAppointment({
    visitorIdOrName,
    staffIdOrName,
    roomIdOrName, // For zoo sessions - cage name goes here instead of staffIdOrName
    title,
    durationMinutes,
    startTime,
    endTime,
    isPrivate = 0, //private attribute is used for zoo sessions only
  }) {
    const visitor = await this.findVisitor(visitorIdOrName, isPrivate);
    
    // For zoo sessions (when roomIdOrName is provided), use room instead of staff
    let staffId = null;
    let roomId = null;
    
    if (roomIdOrName) {
      //Zoo mode: cage goes into roomID, no staff assignment
      const room = await this.findRoom(roomIdOrName);
      roomId = room ? room.roomID : null;
    } else if (staffIdOrName) {
      //Hospital mode: staff member assigned
      const staff = await this.findStaff(staffIdOrName);
      staffId = staff ? staff.staffID : null;
    }

    const durationValue = Number(durationMinutes);
    const duration = Number.isFinite(durationValue) && durationValue > 0 ? durationValue : 30;

    const startTimeValue = startTime && startTime.trim() ? startTime.trim() : null;
    const endTimeValue = endTime && endTime.trim() ? endTime.trim() : null;

    const appointmentDate = startTimeValue || new Date().toISOString();

    const validTypes = ['Low', 'Medium', 'High'];
    let appointmentType = title || 'Medium'; // Default to 'Medium' if no title provided
    
    // Check if title matches a valid type (case-insensitive)
    const normalized = validTypes.find(
      (type) => type.toLowerCase() === appointmentType.trim().toLowerCase()
    );
    
    if (normalized) {
      appointmentType = normalized; // Use the properly cased value
    } else {
      // Map common difficulty names to the valid types
      const titleLower = appointmentType.trim().toLowerCase();
      if (titleLower.includes('surgery') || titleLower.includes('high') || titleLower.includes('complex')) {
        appointmentType = 'High';
      } else if (titleLower.includes('moderate') || titleLower.includes('medium')) {
        appointmentType = 'Medium';
      } else {
        // Default to 'Low' for unknown types
        appointmentType = 'Low';
      }
    }

    const result = await executeStatement(
      `INSERT INTO appointments (
        visitorID, staffID, roomID, appointmentDate, startTime, endTime, duration, appointmentType
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ,
      [
        visitor.visitorID,
        staffId,
        roomId,
        appointmentDate,
        startTimeValue,
        endTimeValue,
        duration,
        appointmentType,
      ],
    );

    const created = await executeQuery(
      `SELECT appointmentID, visitorID, staffID, roomID, appointmentDate, startTime, endTime, duration, appointmentType, status
       FROM appointments WHERE appointmentID = ?`,
      [result.lastInsertRowId],
    );

    return created.length > 0 ? created[0] : null;
  }

  static async deleteAppointment(appointmentId) {
    const idValue = Number(appointmentId);
    if (!Number.isFinite(idValue)) {
      throw new Error("Invalid appointmentId");
    }
    await executeStatement(
      `DELETE FROM appointments WHERE appointmentID = ?`,
      [idValue],
    );
    return true;
  }
}

module.exports = AppointmentDAO;
