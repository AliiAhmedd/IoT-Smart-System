import { executeQuery, executeStatement } from '../db';

export class LocationDAO {
  static async getAllLocations() {
    return await executeQuery(`
      SELECT l.*,
        r.roomName,
        s.name as staffName,
        s.staffType
      FROM location l
      LEFT JOIN room r ON l.roomId = r.roomID
      LEFT JOIN staff s ON l.staffId = s.staffID
      ORDER BY l.locationCoordinates
    `);
  }

  static async getLocationByCoordinates(locationCoordinates) {
    const results = await executeQuery(`
      SELECT l.*,
        r.roomName,
        s.name as staffName,
        s.staffType
      FROM location l
      LEFT JOIN room r ON l.roomId = r.roomID
      LEFT JOIN staff s ON l.staffId = s.staffID
      WHERE l.locationCoordinates = ?
    `, [locationCoordinates]);
    return results.length > 0 ? results[0] : null;
  }

  static async getLocationsByRoom(roomId) {
    return await executeQuery(`
      SELECT l.*,
        s.name as staffName,
        s.staffType
      FROM location l
      LEFT JOIN staff s ON l.staffId = s.staffID
      WHERE l.roomId = ?
      ORDER BY l.locationCoordinates
    `, [roomId]);
  }

  static async getLocationsByStaff(staffId) {
    return await executeQuery(`
      SELECT l.*,
        r.roomName
      FROM location l
      LEFT JOIN room r ON l.roomId = r.roomID
      WHERE l.staffId = ?
      ORDER BY l.locationCoordinates
    `, [staffId]);
  }

  static async createLocation(locationData) {
    const { locationCoordinates, roomId, staffId } = locationData;

    await executeStatement(`
      INSERT INTO location (locationCoordinates, roomId, staffId)
      VALUES (?, ?, ?)
    `, [locationCoordinates, roomId, staffId]);
    return await this.getLocationByCoordinates(locationCoordinates);
  }

  static async updateLocation(locationCoordinates, updates) {
    const allowedFields = ['roomId', 'staffId'];
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (fields.length === 0) {
      throw new Error('No valid fields to update');
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => updates[field]);
    
    const sql = `
      UPDATE location 
      SET ${setClause}
      WHERE locationCoordinates = ?
    `;
    
    await executeStatement(sql, [...values, locationCoordinates]);
    return await this.getLocationByCoordinates(locationCoordinates);
  }

  static async deleteLocation(locationCoordinates) {
    await executeStatement('DELETE FROM location WHERE locationCoordinates = ?', [locationCoordinates]);
    return true;
  }

  static async getStaffAtLocation(locationCoordinates) {
    const results = await executeQuery(`
      SELECT s.*,
        r.roomName as currentLocation
      FROM staff s
      INNER JOIN location l ON s.staffID = l.staffId
      LEFT JOIN room r ON s.currentRoomID = r.roomID
      WHERE l.locationCoordinates = ?
    `, [locationCoordinates]);
    return results.length > 0 ? results[0] : null;
  }
}

export default LocationDAO;
