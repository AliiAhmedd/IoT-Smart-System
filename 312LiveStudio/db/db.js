/**
 * Database Initialization and Connection
 * Handles SQLite database setup for the Hospital Smart System
 */

import * as SQLite from 'expo-sqlite';
//import { Platform } from 'react-native';

const DB_NAME = 'hospital.db';

let database = null;

// is the application running on web
//const isWeb = Platform.OS === 'web';

// Opens the database connection
export async function openDatabase() {
  if (database) {
    return database;
  }

  try {
    //if (isWeb) {
      // For web, use the legacy openDatabase API which works better
     // database = SQLite.openDatabase(DB_NAME);
      //console.log('Database opened successfully (Web)');
   // } else {
      // For mobile, use the async API
      database = await SQLite.openDatabaseAsync(DB_NAME);
      console.log('Database opened successfully (Mobile)');
    //}
    return database;
  } catch (error) {
    console.error('Error opening database:', error);
    throw error;
  }
}

// Initializes the database schema
export async function initializeDatabase() {
  try {
    const db = await openDatabase();
    
    // Get schema (inline for reliability)
    const schema = getInlineSchema();
    
    // Split schema into individual statements and execute so that errors can be caught
    const statements = schema
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));

/*     if (isWeb) {
      await new Promise((resolve, reject) => { // For web, use transaction-based execution
        db.transaction(
          tx => {
            statements.forEach(statement => {
              if (statement.trim()) {
                tx.executeSql(statement);
              }
            });
          },
          error => {
            console.error('Transaction error:', error);
            reject(error);
          },
          () => {
            console.log('Database initialized successfully (Web)');
            resolve(true);
          }
        );
      });
    } else { */
      for (const statement of statements) { // For mobile, use async execution
        if (statement.trim()) {
          await db.execAsync(statement);
        }
      }
      console.log('Database initialized successfully (Mobile)');
    //}

    return true;
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}

async function readSchemaFile() {
  try {
    // In development, read from file system
    const schemaPath = `${FileSystem.documentDirectory}SQLite/schema.sql`;
    
    // Check if schema file exists in assets
    const asset = Asset.fromModule(require('./schema.sql'));
    await asset.downloadAsync();
    
    // Read schema content
    const schema = await FileSystem.readAsStringAsync(asset.localUri);
    return schema;
  } catch (error) {
    // Fallback: return inline schema if file reading fails
    console.warn('Could not read schema file, using inline schema');
    return getInlineSchema();
  }
}


function getInlineSchema() {
  return `
    CREATE TABLE IF NOT EXISTS maps (
        mapID INTEGER PRIMARY KEY AUTOINCREMENT,
        mapName TEXT NOT NULL,
        rows INTEGER NOT NULL CHECK(rows > 0),
        columns INTEGER NOT NULL CHECK(columns > 0),
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS temperature_logs (
        logID INTEGER PRIMARY KEY AUTOINCREMENT,
        roomID INTEGER NOT NULL,
        temperature REAL NOT NULL,
        FOREIGN KEY (roomID) REFERENCES room(roomID) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS room (
        roomID INTEGER PRIMARY KEY AUTOINCREMENT,
        roomName TEXT NOT NULL,
        maxOccupancy INTEGER NOT NULL CHECK(maxOccupancy > 0),
        currentOccupancy INTEGER DEFAULT 0 CHECK(currentOccupancy >= 0),
        position TEXT NOT NULL,
        numberOfNurses INTEGER DEFAULT 0 CHECK(numberOfNurses >= 0),
        mapID INTEGER NOT NULL,
        FOREIGN KEY (mapID) REFERENCES maps(mapID) ON DELETE CASCADE,
        CHECK (currentOccupancy <= maxOccupancy)
    );

    CREATE TABLE IF NOT EXISTS staff (
        staffID INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        staffType TEXT NOT NULL CHECK(staffType IN ('nurse', 'doctor', 'admin')),
        currentRoomID INTEGER,
        isAvailable INTEGER DEFAULT 1 CHECK(isAvailable IN (0, 1)),
        FOREIGN KEY (currentRoomID) REFERENCES room (roomID) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS location (
        locationCoordinates TEXT PRIMARY KEY,
        roomId INTEGER NOT NULL,
        staffId INTEGER NOT NULL,
        FOREIGN KEY (roomId) REFERENCES room (roomID) ON DELETE CASCADE,
        FOREIGN KEY (staffId) REFERENCES staff (staffID) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS visitors (
        visitorID INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        assignedNurseID INTEGER,
        assignedDoctorID INTEGER,
        currentRoomID INTEGER,
        medicalCondition TEXT,
        isActive INTEGER DEFAULT 1 CHECK(isActive IN (0, 1)),
        FOREIGN KEY (assignedNurseID) REFERENCES staff(staffID) ON DELETE SET NULL,
        FOREIGN KEY (assignedDoctorID) REFERENCES staff(staffID) ON DELETE SET NULL,
        FOREIGN KEY (currentRoomID) REFERENCES room (roomID) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS waiting_list (
        waitingID INTEGER PRIMARY KEY AUTOINCREMENT,
        visitorID INTEGER NOT NULL,
        requestedStaffID INTEGER NOT NULL,
        urgency INTEGER NOT NULL DEFAULT 3 CHECK(urgency BETWEEN 1 AND 5),
        reason TEXT,
        status TEXT DEFAULT 'waiting' CHECK(status IN ('waiting', 'in-progress', 'completed', 'cancelled')),
        FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
        FOREIGN KEY (requestedStaffID) REFERENCES staff(staffID) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS appointments (
        appointmentID INTEGER PRIMARY KEY AUTOINCREMENT,
        visitorID INTEGER NOT NULL,
        staffID INTEGER NOT NULL,
        roomID INTEGER,
        appointmentDate DATETIME NOT NULL,
        duration INTEGER DEFAULT 30,
        appointmentType TEXT,
        status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'in-progress', 'completed', 'cancelled', 'no-show')),
        FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
        FOREIGN KEY (staffID) REFERENCES staff(staffID) ON DELETE CASCADE,
        FOREIGN KEY (roomID) REFERENCES room (roomID) ON DELETE SET NULL
    );
  `;
}


// Executes a raw SQL query (SELECT)
export async function executeQuery(sql, params = []) {
  try {
    const db = await openDatabase();
    
    /*if (isWeb) {
      return await new Promise((resolve, reject) => { // For web, use transaction-based execution
        db.transaction(tx => {
          tx.executeSql(
            sql,
            params,
            (_, result) => {
              const rows = [];
              for (let i = 0; i < result.rows.length; i++) {
                rows.push(result.rows.item(i));
              }
              resolve(rows);
            },
            (_, error) => {
              reject(error);
              return false;
            }
          );
        });
      });
    } else {*/
      // For mobile, use async API
      const result = await db.getAllAsync(sql, params);
      return result;
    //}
  } catch (error) {
    console.error('Error executing query:', error);
    throw error;
  }
}

// Executes a raw SQL Statement (INSERT, UPDATE, DELETE)
export async function executeStatement(sql, params = []) {
  try {
    const db = await openDatabase();
    
/*     if (isWeb) {
      // For web, use transaction-based execution
      return await new Promise((resolve, reject) => {
        db.transaction(tx => {
          tx.executeSql(
            sql,
            params,
            (_, result) => {
              resolve({ 
                lastInsertRowId: result.insertId,
                changes: result.rowsAffected 
              });
            },
            (_, error) => {
              reject(error);
              return false;
            }
          );
        });
      });
    } else { */
      // For mobile, use async API
      const result = await db.runAsync(sql, params);
      return result;
    //}
  } catch (error) {
    console.error('Error executing statement:', error);
    throw error;
  }
}

// Closes the db connection
export async function closeDatabase() {
  if (database) {
    //if (!isWeb) {
      await database.closeAsync();
    //}
    database = null;
    console.log('Database closed');
  }
}

// drops all tables and re-initializes the database
export async function resetDatabase() {
  try {
    const db = await openDatabase();
    
    const dropStatements = `
      DROP TABLE IF EXISTS appointments;
      DROP TABLE IF EXISTS waiting_list;
      DROP TABLE IF EXISTS visitors;
      DROP TABLE IF EXISTS location;
      DROP TABLE IF EXISTS staff;
      DROP TABLE IF EXISTS room;
      DROP TABLE IF EXISTS maps;
    `;
    
   /*  if (isWeb) {
      await new Promise((resolve, reject) => {
        db.transaction(
          tx => {
            dropStatements.split(';').forEach(stmt => {
              if (stmt.trim()) {
                tx.executeSql(stmt.trim());
              }
            });
          },
          error => reject(error),
          () => resolve(true)
        );
      });
    } else { */
      await db.execAsync(dropStatements);
    //}
    
    console.log('Database reset successfully');
    await initializeDatabase();
  } catch (error) {
    console.error('Error resetting database:', error);
    throw error;
  }
}


export function getDatabase() {
  return database;
}

export default {
  openDatabase,
  initializeDatabase,
  executeQuery,
  executeStatement,
  closeDatabase,
  resetDatabase,
  getDatabase
};
