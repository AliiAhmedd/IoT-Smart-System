/**
 * Waiting List Data Access Object
 * Handles all database operations for the hospital waiting list/queue system
 */

import { executeQuery, executeStatement } from '../db';

export class WaitingListDAO {
  /**
   * Get all waiting list entries
   * @param {Object} filters - Optional filters
   * @returns {Promise<Array>} Array of waiting list entries
   */
  static async getAllWaitingEntries(filters = {}) {
    let sql = `
      SELECT wl.*,
        v.name as visitorName,
        s.name as staffName,
        s.staffType,
        s.currentRoomID,
        w.roomName as staffLocation
      FROM waiting_list wl
      INNER JOIN visitors v ON wl.visitorID = v.visitorID
      INNER JOIN staff s ON wl.requestedStaffID = s.staffID
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE 1=1
    `;
    const params = [];

    if (filters.status) {
      sql += ' AND wl.status = ?';
      params.push(filters.status);
    }

    if (filters.requestedStaffID) {
      sql += ' AND wl.requestedStaffID = ?';
      params.push(filters.requestedStaffID); 
    }

    if (filters.visitorID) {
      sql += ' AND wl.visitorID = ?';
      params.push(filters.visitorID);
    }

    if (filters.minUrgency) {
      sql += ' AND wl.urgency <= ?';
      params.push(filters.minUrgency);
    }

    sql += ' ORDER BY wl.urgency ASC';
    return await executeQuery(sql, params);
  }

  /**
   * Get waiting list entry by ID
   * @param {number} waitingID - Waiting list entry identifier
   * @returns {Promise<Object|null>} Waiting list entry or null
   */
  static async getWaitingEntryById(waitingID) {
    const sql = `
      SELECT wl.*,
        v.name as visitorName,
        s.name as staffName,
        s.staffType,
        s.currentRoomID,
        s.isAvailable,
        w.roomName as staffLocation
      FROM waiting_list wl
      INNER JOIN visitors v ON wl.visitorID = v.visitorID
      INNER JOIN staff s ON wl.requestedStaffID = s.staffID
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      WHERE wl.waitingID = ?
    `;
    const results = await executeQuery(sql, [waitingID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Add a visitor to the waiting list
   * @param {Object} waitingData - Waiting list entry data
   * @returns {Promise<Object>} Created waiting list entry with ID
   */
  static async addToWaitingList(waitingData) {
    const {
      visitorID,
      requestedStaffID,
      urgency = 3,
      reason = null
    } = waitingData;

    // Check if staff is available
    const staffSql = 'SELECT * FROM staff WHERE staffID = ?';
    const staff = await executeQuery(staffSql, [requestedStaffID]);
    
    if (staff.length === 0) {
      throw new Error('Requested staff member not found');
    }

    const sql = `
      INSERT INTO waiting_list (
        visitorID, requestedStaffID, urgency, reason
      )
      VALUES (?, ?, ?, ?)
    `;

    const result = await executeStatement(sql, [
      visitorID, requestedStaffID, urgency, reason
    ]);

    return await this.getWaitingEntryById(result.lastInsertRowId);
  }

  /**
   * Update waiting list entry
   * @param {number} waitingID - Waiting list entry identifier
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object|null>} Updated waiting list entry
   */
  static async updateWaitingEntry(waitingID, updates) {
    const allowedFields = [
      'urgency', 'reason', 'status'
    ];
    
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    const sql = `
      UPDATE waiting_list 
      SET ${setClause}
      WHERE waitingID = ?
    `;
    
    await executeStatement(sql, [...values, waitingID]);
    return await this.getWaitingEntryById(waitingID);
  }

  /**
   * Start processing a waiting list entry
   * @param {number} waitingID - Waiting list entry identifier
   * @returns {Promise<Object>} Updated waiting list entry
   */
  static async startProcessing(waitingID) {
    return await this.updateWaitingEntry(waitingID, { 
      status: 'in-progress' 
    });
  }

  /**
   * Complete a waiting list entry
   * @param {number} waitingID - Waiting list entry identifier
   * @param {string} notes - Optional completion notes
   * @returns {Promise<Object>} Updated waiting list entry
   */
  static async completeEntry(waitingID) {
    return await this.updateWaitingEntry(waitingID, { 
      status: 'completed'
    });
  }

  /**
   * Cancel a waiting list entry
   * @param {number} waitingID - Waiting list entry identifier
   * @param {string} reason - Cancellation reason
   * @returns {Promise<Object>} Updated waiting list entry
   */
  static async cancelEntry(waitingID, reason = null) {
    return await this.updateWaitingEntry(waitingID, { 
      status: 'cancelled'
    });
  }

  /**
   * Delete a waiting list entry (permanent)
   * @param {number} waitingID - Waiting list entry identifier
   * @returns {Promise<boolean>} Success status
   */
  static async deleteWaitingEntry(waitingID) {
    const sql = 'DELETE FROM waiting_list WHERE waitingID = ?';
    await executeStatement(sql, [waitingID]);
    return true;
  }

  /**
   * Get waiting queue for a specific staff member
   * @param {number} staffID - Staff identifier
   * @param {string} status - Filter by status (default: 'waiting')
   * @returns {Promise<Array>} Array of waiting list entries
   */
  static async getStaffQueue(staffID, status = 'waiting') {
    return await this.getAllWaitingEntries({ 
      requestedStaffID: staffID,
      status 
    });
  }

  /**
   * Get next visitor in queue for a staff member
   * @param {number} staffID - Staff identifier
   * @returns {Promise<Object|null>} Next waiting list entry or null
   */
  static async getNextInQueue(staffID) {
    const sql = `
      SELECT wl.*,
        v.name as visitorName
      FROM waiting_list wl
      INNER JOIN visitors v ON wl.visitorID = v.visitorID
      WHERE wl.requestedStaffID = ? AND wl.status = 'waiting'
      ORDER BY wl.urgency ASC
      LIMIT 1
    `;
    const results = await executeQuery(sql, [staffID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Get current staff location
   * @param {number} staffID - Staff identifier
   * @returns {Promise<Object|null>} Staff location information
   */
  static async getStaffLocation(staffID) {
    const sql = `
      SELECT s.*,
        w.roomName,
        w.gridRow,
        w.gridColumn,
        m.mapName,
        m.mapID
      FROM staff s
      LEFT JOIN room w ON s.currentRoomID = w.roomID
      LEFT JOIN maps m ON w.mapID = m.mapID
      WHERE s.staffID = ?
    `;
    const results = await executeQuery(sql, [staffID]);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Get waiting list statistics
   * @returns {Promise<Object>} Waiting list statistics
   */
  static async getWaitingListStatistics() {
    const sql = `
      SELECT 
        COUNT(*) as totalEntries,
        COUNT(CASE WHEN status = 'waiting' THEN 1 END) as waitingCount,
        COUNT(CASE WHEN status = 'in-progress' THEN 1 END) as inProgressCount,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completedCount,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelledCount,
        COUNT(CASE WHEN urgency = 1 THEN 1 END) as urgentCount
      FROM waiting_list
    `;
    const results = await executeQuery(sql);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Get queue position for a visitor
   * @param {number} waitingID - Waiting list entry identifier
   * @returns {Promise<number>} Queue position (1-based)
   */
  static async getQueuePosition(waitingID) {
    const entry = await this.getWaitingEntryById(waitingID);
    if (!entry || entry.status !== 'waiting') return null;

    const sql = `
      SELECT COUNT(*) + 1 as position
      FROM waiting_list
      WHERE requestedStaffID = ?
        AND status = 'waiting'
        AND urgency < ?
    `;
    
    const results = await executeQuery(sql, [
      entry.requestedStaffID,
      entry.urgency
    ]);
    
    return results.length > 0 ? results[0].position : null;
  }

  /**
   * Update urgency level
   * @param {number} waitingID - Waiting list entry identifier
   * @param {number} newUrgency - New urgency level (1-5)
   * @returns {Promise<Object>} Updated waiting list entry
   */
  static async updateUrgency(waitingID, newUrgency) {
    if (newUrgency < 1 || newUrgency > 5) {
      throw new Error('Urgency must be between 1 and 5');
    }
    
    return await this.updateWaitingEntry(waitingID, { urgency: newUrgency });
  }

  /**
   * Get high priority entries (urgency 1-2)
   * @returns {Promise<Array>} Array of high priority entries
   */
  static async getHighPriorityEntries() {
    return await this.getAllWaitingEntries({ 
      status: 'waiting',
      minUrgency: 2 
    });
  }
}

export default WaitingListDAO;
