/**
 * Staff Data Access Object
 * Handles all database operations for hospital staff (nurses, doctors, admins)
 */

import { executeQuery, executeStatement } from '../db';

export class StaffDAO {
  static async getAllStaff(filters = {}) {
    let sql = `
      SELECT s.*,
        w.roomName as currentLocation
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE 1=1
    `;
    const params = [];

    if (filters.staffType) {
      sql += ' AND s.staffType = ?';
      params.push(filters.staffType);
    }

    if (filters.isAvailable !== undefined) {
      sql += ' AND s.isAvailable = ?';
      params.push(filters.isAvailable ? 1 : 0);
    }

    if (filters.currentRoomID) {
      sql += ' AND s.currentRoomID = ?';
      params.push(filters.currentRoomID);
    }

    sql += ' ORDER BY s.staffType, s.name';
    return await executeQuery(sql, params);
  }

  static async getStaffById(staffID) {
    const sql = `
      SELECT s.*,
        w.roomName as currentLocation,
        m.mapID,
        m.mapName
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      LEFT JOIN maps m ON w.mapID = m.mapID
      WHERE s.staffID = ?
    `;
    const results = await executeQuery(sql, [staffID]);
    return results.length > 0 ? results[0] : null;
  }

  static async createStaff(staffData) {
    const {
      name,
      staffType,
      currentRoomID = null,
      isAvailable = 1
    } = staffData;

    // Validate staffType
    if (!['nurse', 'doctor', 'admin'].includes(staffType)) {
      throw new Error('Invalid staff type. Must be nurse, doctor, or admin');
    }

    const sql = `
      INSERT INTO staff (
        name, staffType, currentRoomID, isAvailable
      )
      VALUES (?, ?, ?, ?)
    `;

    const result = await executeStatement(sql, [
      name, staffType, currentRoomID, isAvailable
    ]);

    return await this.getStaffById(result.lastInsertRowId);
  }


  static async updateStaff(staffID, updates) {
    const allowedFields = [
      'name', 'staffType', 'currentRoomID', 'isAvailable'
    ];
    
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    const sql = `
      UPDATE staff 
      SET ${setClause}
      WHERE staffID = ?
    `;
    
    await executeStatement(sql, [...values, staffID]);
    return await this.getStaffById(staffID);
  }

  static async deleteStaff(staffID) {
    const sql = 'DELETE FROM staff WHERE staffID = ?';
    await executeStatement(sql, [staffID]);
    return true;
  }


  static async updateLocation(staffID, roomID) {
    return await this.updateStaff(staffID, { currentRoomID: roomID });
  }


  static async updateAvailability(staffID, isAvailable) {
    return await this.updateStaff(staffID, { 
      isAvailable: isAvailable ? 1 : 0 
    });
  }


  static async getNurses(availableOnly = false) {
    const filters = { staffType: 'nurse' };
    if (availableOnly) {
      filters.isAvailable = true;
    }
    return await this.getAllStaff(filters);
  }


  static async getDoctors(availableOnly = false) {
    let sql = `
      SELECT s.*,
        w.roomName as currentLocation
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE s.staffType = 'doctor'
    `;
    const params = [];

    if (availableOnly) {
      sql += ' AND s.isAvailable = 1';
    }

    sql += ' ORDER BY s.name';
    return await executeQuery(sql, params);
  }

  static async getAdmins() {
    return await this.getAllStaff({ staffType: 'admin' });
  }

  /**
   * Get assigned visitors for a staff member
   * @param {number} staffID - Staff identifier
   * @param {string} assignmentType - 'nurse' or 'doctor'
   * @returns {Promise<Array>} Array of assigned visitors
   */
  static async getAssignedVisitors(staffID, assignmentType = 'nurse') {
    const column = assignmentType === 'nurse' ? 'assignedNurseID' : 'assignedDoctorID';
    
    const sql = `
      SELECT v.*,
        w.roomName as currentRoomName
      FROM visitors v
      LEFT JOIN room w ON v.currentRoomID = w.roomID
      WHERE v.${column} = ? AND v.isActive = 1
    `;
    
    return await executeQuery(sql, [staffID]);
  }


  static async getStaffWorkload(staffID) {
    const staff = await this.getStaffById(staffID);
    if (!staff) return null;

    const assignmentColumn = staff.staffType === 'nurse' ? 'assignedNurseID' : 'assignedDoctorID';
    
    const sql = `
      SELECT 
        COUNT(*) as totalAssigned,
        COUNT(CASE WHEN currentRoomID IS NOT NULL THEN 1 END) as admitted,
        COUNT(CASE WHEN currentRoomID IS NULL THEN 1 END) as outpatient
      FROM visitors
      WHERE ${assignmentColumn} = ? AND isActive = 1
    `;
    
    const results = await executeQuery(sql, [staffID]);
    const workload = results.length > 0 ? results[0] : null;

    // Get waiting list count
    const waitingSql = `
      SELECT COUNT(*) as waitingCount
      FROM waiting_list
      WHERE requestedStaffID = ? AND status = 'waiting'
    `;
    const waitingResults = await executeQuery(waitingSql, [staffID]);
    const waitingCount = waitingResults.length > 0 ? waitingResults[0].waitingCount : 0;

    return {
      ...staff,
      ...workload,
      waitingCount
    };
  }

  static async findAvailableStaff(staffType) {
    let sql = `
      SELECT s.*,
        w.roomName as currentLocation,
        COUNT(v.visitorID) as patientCount
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      LEFT JOIN visitors v ON (
        CASE 
          WHEN s.staffType = 'nurse' THEN v.assignedNurseID = s.staffID
          WHEN s.staffType = 'doctor' THEN v.assignedDoctorID = s.staffID
        END
      ) AND v.isActive = 1
      WHERE s.staffType = ? AND s.isAvailable = 1
      GROUP BY s.staffID ORDER BY patientCount ASC, s.name
    `;
    const params = [staffType];
    return await executeQuery(sql, params);
  }


  static async searchStaff(searchTerm) {
    const sql = `
      SELECT s.*,
        w.roomName as currentLocation
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE s.name LIKE ?
      ORDER BY s.staffType, s.name
    `;
    const searchPattern = `%${searchTerm}%`;
    return await executeQuery(sql, [searchPattern]);
  }


  static async getStaffSchedule(date = null) {
    const sql = `
      SELECT s.*,
        w.roomName as currentLocation
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE s.staffType IN ('nurse', 'doctor')
      ORDER BY s.staffType, s.name
    `;
    return await executeQuery(sql);
  }


  static async getStaffStatistics() {
    const sql = `
      SELECT 
        COUNT(*) as totalStaff,
        COUNT(CASE WHEN staffType = 'nurse' THEN 1 END) as totalNurses,
        COUNT(CASE WHEN staffType = 'doctor' THEN 1 END) as totalDoctors,
        COUNT(CASE WHEN staffType = 'admin' THEN 1 END) as totalAdmins,
        COUNT(CASE WHEN isAvailable = 1 THEN 1 END) as availableStaff,
        COUNT(CASE WHEN isAvailable = 0 THEN 1 END) as unavailableStaff,
        COUNT(CASE WHEN currentRoomID IS NOT NULL THEN 1 END) as staffOnDuty
      FROM staff
    `;
    const results = await executeQuery(sql);
    return results.length > 0 ? results[0] : null;
  }


}

export default StaffDAO;
