const { executeQuery, executeStatement } = require('../db');

class VisitorDAO {
  static async getAllVisitors(filters = {}) {
    let sql = `
      SELECT v.*,
        n.name as nurseName,
        d.name as doctorName,
        w.roomName as currentRoomName
      FROM visitors v
      LEFT JOIN staff n ON v.assignedNurseID = n.staffID
      LEFT JOIN staff d ON v.assignedDoctorID = d.staffID
      LEFT JOIN room w ON v.currentRoomID = w.roomID
      WHERE 1=1
    `;
    const params = [];

    if (filters.isActive !== undefined) {
      sql += ' AND v.isActive = ?';
      params.push(filters.isActive ? 1 : 0);
    }

    if (filters.currentRoomID) {
      sql += ' AND v.currentRoomID = ?';
      params.push(filters.currentRoomID);
    }

    if (filters.assignedNurseID) {
      sql += ' AND v.assignedNurseID = ?';
      params.push(filters.assignedNurseID);
    }

    if (filters.assignedDoctorID) {
      sql += ' AND v.assignedDoctorID = ?';
      params.push(filters.assignedDoctorID);
    }

    sql += ' ORDER BY v.name';
    return await executeQuery(sql, params);
  }

  static async getVisitorById(visitorID) {
    const results = await executeQuery(`
      SELECT v.*,
        n.name as nurseName,
        d.name as doctorName,
        w.roomName as currentRoomName
      FROM visitors v
      LEFT JOIN staff n ON v.assignedNurseID = n.staffID
      LEFT JOIN staff d ON v.assignedDoctorID = d.staffID
      LEFT JOIN room w ON v.currentRoomID = w.roomID
      WHERE v.visitorID = ?
    `, [visitorID]);
    return results.length > 0 ? results[0] : null;
  }

  static async createVisitor(visitorData) {
    const {
      name,
      assignedNurseID = null,
      assignedDoctorID = null,
      currentRoomID = null,
      medicalCondition = null,
      isActive = 1
    } = visitorData;

    const result = await executeStatement(`
      INSERT INTO visitors (
        name, assignedNurseID, assignedDoctorID, currentRoomID, medicalCondition, isActive
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `, [
      name, assignedNurseID, assignedDoctorID, currentRoomID, medicalCondition, isActive
    ]);

    return await this.getVisitorById(result.lastInsertRowId);
  }

  static async updateVisitor(visitorID, updates) {
    const allowedFields = [
      'name', 'assignedNurseID', 'assignedDoctorID', 'currentRoomID',
      'medicalCondition', 'isActive'
    ];
    
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    await executeStatement(`
      UPDATE visitors 
      SET ${setClause}
      WHERE visitorID = ?
    `, [...values, visitorID]);
    return await this.getVisitorById(visitorID);
  }

  static async deleteVisitor(visitorID) {
    await executeStatement(`DELETE FROM visitors WHERE visitorID = ?`, [visitorID]);
    return true;
  }

  static async getActiveVisitors() {
    return await this.getAllVisitors({ isActive: 1 });
  }

  static async checkIn(visitorData) {
    return await this.createVisitor({ ...visitorData, isActive: 1 });
  }

  static async checkOut(visitorID) {
    return await this.updateVisitor(visitorID, { isActive: 0, currentRoomID: null });
  }

  static async assignStaff(visitorID, staffID, staffType) {
    const field = staffType === 'nurse' ? 'assignedNurseID' : 'assignedDoctorID'; // determines which field to update based on staff type
    return await this.updateVisitor(visitorID, { [field]: staffID });
  }

  static async getVisitorsByStaff(staffID, staffType = 'nurse') {
    const field = staffType === 'nurse' ? 'assignedNurseID' : 'assignedDoctorID'; // determines which field to filter by based on staff type
    return await this.getAllVisitors({ [field]: staffID, isActive: 1 });
  }

  static async getVisitorHistory(visitorID) {
    const results = await executeQuery(`
      SELECT 
        a.appointmentID,
        a.appointmentDate,
        a.duration,
        a.appointmentType,
        a.status,
        s.name as staffName,
        s.staffType,
        w.roomName
      FROM appointments a
      JOIN staff s ON a.staffID = s.staffID
      LEFT JOIN room w ON a.roomID = w.roomID
      WHERE a.visitorID = ?
      ORDER BY a.appointmentDate DESC
    `, [visitorID]);
    
    return results;
  }

  static async getVisitorStatistics() {
    const results = await executeQuery(`
      SELECT 
        COUNT(*) as totalVisitors,
        SUM(isActive) as activeVisitors,
        COUNT(*) - SUM(isActive) as inactiveVisitors,
        COUNT(DISTINCT currentRoomID) as occupiedRooms
      FROM visitors
    `);
    
    return results.length > 0 ? results[0] : null;
  }
}

module.exports = VisitorDAO;
