/**
 * Ward/Room Data Access Object
 * Handles all database operations for hospital wards and rooms
 */

import { executeQuery, executeStatement } from '../db.js';

export class WardDAO {
  /**
   * Get all wards
   * @param {Object} filters - Optional filters
   * @returns {Promise<Array>} Array of ward objects
   */
  static async getAllWards(filters = {}) {
    let sql = 'SELECT * FROM room WHERE 1=1';
    const params = [];

    if (filters.mapID) {
      sql += ' AND mapID = ?';
      params.push(filters.mapID);
    }

    sql += ' ORDER BY roomName';
    return await executeQuery(sql, params);
  }

  /**
   * Get ward by ID
   * @param {number} roomID - Room identifier
   * @returns {Promise<Object|null>} Ward object or null
   */
  static async getWardById(roomID) {
    const results = await executeQuery('SELECT * FROM room WHERE roomID = ?', [roomID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Create a new ward
   * @param {Object} wardData - Ward data object
   * @returns {Promise<Object>} Created ward with ID
   */
  static async createWard(wardData) {
    const {
      roomName,
      maxOccupancy,
      mapID,
      position,
      currentOccupancy = 0,
      numberOfNurses = 0,
      //currentOccupancy = 0,
      //numberOfNurses = 0,
      //nurseNames = null,
      //gridRow = null,
      //gridColumn = null
    } = wardData;

    const sql =`
      INSERT INTO room (
        roomName, maxOccupancy,
        mapID, position,currentOccupancy,numberOfNurses
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const result = await executeStatement(sql, [
      roomName, maxOccupancy, mapID, position, currentOccupancy, numberOfNurses
    ]);

    return await this.getWardById(result.lastInsertRowId);
  }


  static async logRoomTemperature(roomID, temperature) {
    const sql = `
      INSERT INTO temperature_logs (roomID, temperature)
      VALUES (?, ?)
    `;
    await executeStatement(sql, [roomID, temperature]);
  }
  /**
   * Update an existing ward
   * @param {number} roomID - Room identifier
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object|null>} Updated ward object
   */
  static async updateWard(roomID, updates) {
    const allowedFields = [
      'roomName', 'maxOccupancy', 'mapID', 'position','currentOccupancy','numberOfNurses'
      
    ];
    
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    await executeStatement(`
      UPDATE room 
      SET ${setClause}
      WHERE roomID = ?
    `, [...values, roomID]);
    return await this.getWardById(roomID);
  }

  /**
   * Delete a ward
   * @param {number} roomID - Room identifier
   * @returns {Promise<boolean>} Success status
   */
  static async deleteWard(roomID) {
    await executeStatement('DELETE FROM room WHERE roomID = ?', [roomID]);
    return true;
  }

  /**
   * Get all visitors currently in a ward
   * @param {number} roomID - Room identifier
   * @returns {Promise<Array>} Array of visitor objects
   */
  static async getVisitorsInWard(roomID) {
    return await executeQuery(`
      SELECT v.*, 
        n.name as nurseName,
        d.name as doctorName
      FROM visitors v
      LEFT JOIN staff n ON v.assignedNurseID = n.staffID
      LEFT JOIN staff d ON v.assignedDoctorID = d.staffID
      WHERE v.currentRoomID = ? AND v.isActive = 1
    `, [roomID]);
  }

  /**
   * Get all staff currently in a ward
   * @param {number} roomID - Room identifier
   * @returns {Promise<Array>} Array of staff objects
   */
  static async getStaffInWard(roomID) {
    return await executeQuery(`
      SELECT * FROM staff 
      WHERE currentRoomID = ?
      ORDER BY staffType, name
    `, [roomID]);
  }

  /**
   * Update ward occupancy
   * @param {number} roomID - Room identifier
   * @param {number} change - Change in occupancy (positive or negative)
   * @returns {Promise<Object>} Updated ward object
   */
  static async updateOccupancy(roomID, change) {
    const ward = await this.getWardById(roomID);
    if (!ward) {
      throw new Error('Ward not found');
    }

    const newOccupancy = ward.currentOccupancy + change;
    
    if (newOccupancy < 0) {
      throw new Error('Occupancy cannot be negative');
    }
    
    if (newOccupancy > ward.maxOccupancy) {
      throw new Error('Occupancy cannot exceed maximum capacity');
    }

    return await this.updateWard(roomID, { currentOccupancy: newOccupancy });
  }

  /**
   * Get available wards with capacity
   * @param {string} roomType - Optional room type filter
   * @returns {Promise<Array>} Array of available wards
   */
  static async getAvailableWards() {
    return await executeQuery(`
      SELECT *, (maxOccupancy - currentOccupancy) as availableCapacity
      FROM room 
      WHERE currentOccupancy < maxOccupancy
      ORDER BY availableCapacity DESC, roomName
    `);
  }

  /**
   * Get ward statistics
   * @param {number} roomID - Room identifier
   * @returns {Promise<Object>} Ward statistics
   */
  static async getWardStatistics(roomID) {
    const results = await executeQuery(`
      SELECT 
        w.*,
        (w.maxOccupancy - w.currentOccupancy) as availableCapacity,
        COUNT(DISTINCT v.visitorID) as patientCount,
        COUNT(DISTINCT s.staffID) as staffCount,
        COUNT(DISTINCT CASE WHEN s.staffType = 'nurse' THEN s.staffID END) as nurseCount,
        COUNT(DISTINCT CASE WHEN s.staffType = 'doctor' THEN s.staffID END) as doctorCount
      FROM room w
      LEFT JOIN visitors v ON v.currentRoomID = w.roomID AND v.isActive = 1
      LEFT JOIN staff s ON s.currentRoomID = w.roomID
      WHERE w.roomID = ?
      GROUP BY w.roomID
    `, [roomID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Check if ward has available capacity
   * @param {number} roomID - Room identifier
   * @param {number} requiredCapacity - Required number of beds
   * @returns {Promise<boolean>} Availability status
   */
  static async hasCapacity(roomID, requiredCapacity = 1) {
    const ward = await this.getWardById(roomID);
    if (!ward) return false;
    
    return (ward.maxOccupancy - ward.currentOccupancy) >= requiredCapacity;
  }

  /**
   * Assign nurses to a ward
   * @param {number} roomID - Room identifier
   * @param {Array<string>} nurseNames - Array of nurse names
   * @returns {Promise<Object>} Updated ward object
   */
  static async assignNurses(roomID, nurseNames) {
    const nurseNamesStr = nurseNames.join(', ');
    return await this.updateWard(roomID, {
      nurseNames: nurseNamesStr,
      numberOfNurses: nurseNames.length
    });
  }
}

export default WardDAO;
