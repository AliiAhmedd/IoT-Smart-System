/**
 * Visitor Data Access Object
 * Handles all database operations for hospital visitors/patients
 */

import { executeQuery, executeStatement } from '../db';
import { WardDAO } from './WardDAO';

export class VisitorDAO {
  /**
   * Get all visitors
   * @param {Object} filters - Optional filters
   * @returns {Promise<Array>} Array of visitor objects
   */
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

    if (filters.assignedNurseID) {
      sql += ' AND v.assignedNurseID = ?';
      params.push(filters.assignedNurseID);
    }

    if (filters.assignedDoctorID) {
      sql += ' AND v.assignedDoctorID = ?';
      params.push(filters.assignedDoctorID);
    }

    if (filters.currentRoomID) {
      sql += ' AND v.currentRoomID = ?';
      params.push(filters.currentRoomID);
    }

    sql += ' ORDER BY v.name';
    return await executeQuery(sql, params);
  }

  /**
   * Get visitor by ID
   * @param {number} visitorID - Visitor identifier
   * @returns {Promise<Object|null>} Visitor object or null
   */
  static async getVisitorById(visitorID) {
    const sql = `
      SELECT v.*,
        n.name as nurseName,
        d.name as doctorName,
        w.roomName as currentRoomName
      FROM visitors v
      LEFT JOIN staff n ON v.assignedNurseID = n.staffID
      LEFT JOIN staff d ON v.assignedDoctorID = d.staffID
      LEFT JOIN room w ON v.currentRoomID = w.roomID
      WHERE v.visitorID = ?
    `;
    const results = await executeQuery(sql, [visitorID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Create a new visitor/patient
   * @param {Object} visitorData - Visitor data object
   * @returns {Promise<Object>} Created visitor with ID
   */
  static async createVisitor(visitorData) {
    const {
      name,
      assignedNurseID = null,
      assignedDoctorID = null,
      currentRoomID = null,
      medicalCondition = null,
      isActive = 1
    } = visitorData;

    const sql = `
      INSERT INTO visitors (
        name, assignedNurseID, assignedDoctorID, currentRoomID,
        medicalCondition, isActive
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const result = await executeStatement(sql, [
      name, assignedNurseID, assignedDoctorID, currentRoomID,
      medicalCondition, isActive
    ]);

    return await this.getVisitorById(result.lastInsertRowId);
  }

  /**
   * Update an existing visitor
   * @param {number} visitorID - Visitor identifier
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object|null>} Updated visitor object
   */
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
    
    const sql = `
      UPDATE visitors 
      SET ${setClause}
      WHERE visitorID = ?
    `;
    
    await executeStatement(sql, [...values, visitorID]);
    return await this.getVisitorById(visitorID);
  }

  /**
   * Delete a visitor (soft delete - mark as inactive)
   * @param {number} visitorID - Visitor identifier
   * @returns {Promise<boolean>} Success status
   */
  static async deleteVisitor(visitorID) {
    return await this.updateVisitor(visitorID, { 
      isActive: 0
    });
  }

  /**
   * Hard delete a visitor (permanent)
   * @param {number} visitorID - Visitor identifier
   * @returns {Promise<boolean>} Success status
   */
  static async permanentlyDeleteVisitor(visitorID) {
    const sql = 'DELETE FROM visitors WHERE visitorID = ?';
    await executeStatement(sql, [visitorID]);
    return true;
  }

  /**
   * Discharge a visitor
   * @param {number} visitorID - Visitor identifier
   * @returns {Promise<Object>} Updated visitor object
   */
  static async dischargeVisitor(visitorID) {
    return await this.updateVisitor(visitorID, {
      isActive: 0,
      currentRoomID: null
    });
  }

  /**
   * Admit a visitor to a room
   * @param {number} visitorID - Visitor identifier
   * @param {number} roomID - Room identifier
   * @returns {Promise<Object>} Updated visitor object
   */
  static async admitToRoom(visitorID, roomID) {
    const visitor = await this.getVisitorById(visitorID);
    
    // If visitor was in another room, decrease that room's occupancy
    if (visitor.currentRoomID) {
      await WardDAO.updateOccupancy(visitor.currentRoomID, -1);
    }
    
    // Increase new room's occupancy
    await WardDAO.updateOccupancy(roomID, 1);
    
    // Update visitor's room
    return await this.updateVisitor(visitorID, { currentRoomID: roomID });
  }

  /**
   * Transfer visitor to another room
   * @param {number} visitorID - Visitor identifier
   * @param {number} newRoomID - New room identifier
   * @returns {Promise<Object>} Updated visitor object
   */
  static async transferToRoom(visitorID, newRoomID) {
    return await this.admitToRoom(visitorID, newRoomID);
  }

  /**
   * Assign nurse to visitor
   * @param {number} visitorID - Visitor identifier
   * @param {number} nurseID - Nurse staff identifier
   * @returns {Promise<Object>} Updated visitor object
   */
  static async assignNurse(visitorID, nurseID) {
    return await this.updateVisitor(visitorID, { assignedNurseID: nurseID });
  }

  /**
   * Assign doctor to visitor
   * @param {number} visitorID - Visitor identifier
   * @param {number} doctorID - Doctor staff identifier
   * @returns {Promise<Object>} Updated visitor object
   */
  static async assignDoctor(visitorID, doctorID) {
    return await this.updateVisitor(visitorID, { assignedDoctorID: doctorID });
  }

  /**
   * Get visitor's medical history
   * @param {number} visitorID - Visitor identifier
   * @returns {Promise<Object>} Visitor with appointments and waiting list history
   */
  static async getVisitorHistory(visitorID) {
    const visitor = await this.getVisitorById(visitorID);
    if (!visitor) return null;

    // Get appointments
    const appointmentsSql = `
      SELECT a.*,
        s.name as staffName,
        s.staffType,
        w.roomName
      FROM appointments a
      LEFT JOIN staff s ON a.staffID = s.staffID
      LEFT JOIN room w ON a.roomID = w.roomID
      WHERE a.visitorID = ?
      ORDER BY a.appointmentDate DESC
    `;
    const appointments = await executeQuery(appointmentsSql, [visitorID]);

    // Get waiting list entries
    const waitingListSql = `
      SELECT wl.*,
        s.name as staffName,
        s.staffType
      FROM waiting_list wl
      LEFT JOIN staff s ON wl.requestedStaffID = s.staffID
      WHERE wl.visitorID = ?
    `;
    const waitingList = await executeQuery(waitingListSql, [visitorID]);

    return {
      ...visitor,
      appointments,
      waitingList
    };
  }

  /**
   * Search visitors by name or phone
   * @param {string} searchTerm - Search term
   * @returns {Promise<Array>} Array of matching visitors
   */
  static async searchVisitors(searchTerm) {
    const sql = `
      SELECT v.*,
        n.name as nurseName,
        d.name as doctorName,
        w.roomName as currentRoomName
      FROM visitors v
      LEFT JOIN staff n ON v.assignedNurseID = n.staffID
      LEFT JOIN staff d ON v.assignedDoctorID = d.staffID
      LEFT JOIN room w ON v.currentRoomID = w.roomID
      WHERE v.name LIKE ?
      ORDER BY v.name
    `;
    const searchPattern = `%${searchTerm}%`;
    return await executeQuery(sql, [searchPattern]);
  }

  /**
   * Get all active visitors (currently admitted)
   * @returns {Promise<Array>} Array of active visitors
   */
  static async getActiveVisitors() {
    return await this.getAllVisitors({ isActive: true });
  }

  /**
   * Get visitor statistics
   * @returns {Promise<Object>} Overall visitor statistics
   */
  static async getVisitorStatistics() {
    const sql = `
      SELECT 
        COUNT(*) as totalVisitors,
        COUNT(CASE WHEN isActive = 1 THEN 1 END) as activeVisitors,
        COUNT(CASE WHEN isActive = 0 THEN 1 END) as dischargedVisitors,
        COUNT(CASE WHEN currentRoomID IS NOT NULL AND isActive = 1 THEN 1 END) as admittedVisitors,
        COUNT(DISTINCT assignedNurseID) as uniqueNurses,
        COUNT(DISTINCT assignedDoctorID) as uniqueDoctors
      FROM visitors
    `;
    const results = await executeQuery(sql);
    return results.length > 0 ? results[0] : null;
  }
}

export default VisitorDAO;
