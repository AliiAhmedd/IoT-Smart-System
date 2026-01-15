/**
 * Map Data Access Object
 * Handles all database operations for hospital maps
 */

import { executeQuery, executeStatement } from '../db';

export class MapDAO {
  /**
   * Get all maps
   * @returns {Promise<Array>} Array of map objects
   */
  static async getAllMaps() {
    const sql = `
      SELECT * FROM maps 
      ORDER BY createdAt DESC
    `;
    return await executeQuery(sql);
  }


  static async getMapById(mapID) {
    const sql = `
      SELECT * FROM maps 
      WHERE mapID = ?
    `;
    const results = await executeQuery(sql, [mapID]);
    return results.length > 0 ? results[0] : null;
  }


  static async createMap({ mapName, rows, columns }) {
    const sql = `
      INSERT INTO maps (mapName, rows, columns)
      VALUES (?, ?, ?)
    `;
    const result = await executeStatement(sql, [mapName, rows, columns]);
    return await this.getMapById(result.lastInsertRowId);
  }


  static async updateMap(mapID, updates) {
    const allowedFields = ['mapName', 'rows', 'columns'];
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    const sql = `
      UPDATE maps 
      SET ${setClause}, updatedAt = CURRENT_TIMESTAMP
      WHERE mapID = ?
    `;
    
    await executeStatement(sql, [...values, mapID]);
    return await this.getMapById(mapID);
  }

  static async deleteMap(mapID) {
    const sql = `DELETE FROM maps WHERE mapID = ?`;
    await executeStatement(sql, [mapID]);
    return true;
  }

  static async getWardsByMap(mapID) {
    const sql = `
      SELECT * FROM room 
      WHERE mapID = ?
      ORDER BY gridRow, gridColumn
    `;
    return await executeQuery(sql, [mapID]);
  }

  static async getMapWithLayout(mapID) {
    const map = await this.getMapById(mapID);
    if (!map) return null;

    const wards = await this.getWardsByMap(mapID);
    
    // Create a 2D grid
    const grid = Array(map.rows).fill(null).map(() => Array(map.columns).fill(null));
    
    // Place wards on the grid
    wards.forEach(ward => {
      if (ward.gridRow !== null && ward.gridColumn !== null) {
        if (ward.gridRow < map.rows && ward.gridColumn < map.columns) {
          grid[ward.gridRow][ward.gridColumn] = ward;
        }
      }
    });

    return {
      ...map,
      grid,
      wards
    };
  }

  static async getMapStatistics(mapID) {
    const sql = `
      SELECT 
        COUNT(w.roomID) as totalRooms,
        SUM(w.maxOccupancy) as totalCapacity,
        SUM(w.currentOccupancy) as currentOccupancy
      FROM room w
      WHERE w.mapID = ?
    `;
    const results = await executeQuery(sql, [mapID]);
    return results.length > 0 ? results[0] : null;
  }
}

export default MapDAO;
