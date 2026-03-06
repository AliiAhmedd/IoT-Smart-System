const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "hospital.db");
const DB_KEY = process.env.DB_KEY;
if (!DB_KEY) throw new Error("DB_KEY not set");

const DB = DB_PATH; //path.join(__dirname, 'hospital.db');
console.log("[DB.js] DB Path Running: ", DB_PATH);
let database = null;

function openDatabase() {
  if (database) {
    return database;
  }

  return new Promise((resolve, reject) => {
    // returns a promise which is used to handle async db opening
    database = new sqlite3.Database(DB, (err) => {
      if (err) {
        console.error("Error opening DB:", err);
        reject(err); // reject the promise on error
      } else {
        console.log("DB successfully opened");
        if (DB_KEY) {
          database.serialize(() => {
            database.run("PRAGMA key = ?", [DB_KEY], (keyErr) => {
              console.log("Key Set");
              if (keyErr) return reject(keyErr);
              return resolve(database);
            });
          });
        } else {
          return resolve(database);
        }
        resolve(database); // resolve the promise with the db object
      }
    });
  });
}

async function clearAllData() {
  try {
    const db = await openDatabase();

    await new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run("PRAGMA foreign_keys = OFF");

        db.all(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
          async (err, tables) => {
            if (err) return reject(err);

            for (const table of tables) {
              await new Promise((res, rej) => {
                db.run(`DELETE FROM ${table.name}`, (err) => {
                  if (err) rej(err);
                  else res();
                });
              });
            }

            // Reset AUTOINCREMENT counters
            db.run("DELETE FROM sqlite_sequence", (err) => {
              if (err) return reject(err);

              db.run("PRAGMA foreign_keys = ON");
              console.log("All table data cleared successfully");
              resolve();
            });
          },
        );
      });
    });
  } catch (error) {
    console.error("Error clearing database:", error);
    throw error;
  }
}

function getSchema() {
  return `
    CREATE TABLE IF NOT EXISTS branches (
        branchID INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        createdAt DATETIME NOT NULL
    );
    CREATE TABLE IF NOT EXISTS maps (
        mapID INTEGER PRIMARY KEY AUTOINCREMENT,
        mapName TEXT NOT NULL,
        rows INTEGER NOT NULL,
        columns INTEGER NOT NULL,
        branchName TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS temperature_logs (
        logID INTEGER PRIMARY KEY AUTOINCREMENT,
        roomID INTEGER NOT NULL,
        temperature REAL NOT NULL,
        createdAt DATETIME,
        FOREIGN KEY (roomID) REFERENCES room(roomID) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS pico_sensor_logs (
        logID INTEGER PRIMARY KEY AUTOINCREMENT,
        roomID INTEGER NOT NULL,
        humidity REAL,
        pressure REAL,
        soundLevel INTEGER,
        lightR INTEGER,
        lightG INTEGER,
        lightB INTEGER,
        lightC INTEGER,
        createdAt DATETIME NOT NULL,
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
        animalID INTEGER,
        FOREIGN KEY (mapID) REFERENCES maps(mapID) ON DELETE CASCADE,
        FOREIGN KEY (animalID) REFERENCES animal_types(animalID),
        CHECK (currentOccupancy <= maxOccupancy)
    );
    CREATE TABLE IF NOT EXISTS staff (
        staffID INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        staffType TEXT NOT NULL,
        currentRoomID INTEGER,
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
        currentRoomID INTEGER,
        medicalCondition TEXT,
        isPrivate INTEGER DEFAULT 0,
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
        staffID INTEGER,
        roomID INTEGER,
        appointmentDate DATETIME NOT NULL,
        startTime TEXT,
        endTime TEXT,
        duration INTEGER DEFAULT 30,
        appointmentType TEXT,
        status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'in-progress', 'completed', 'cancelled', 'no-show')),
        FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
        FOREIGN KEY (staffID) REFERENCES staff(staffID) ON DELETE CASCADE,
        FOREIGN KEY (roomID) REFERENCES room (roomID) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS visitor_logs (
      logID INTEGER PRIMARY KEY AUTOINCREMENT,
      externalId TEXT,
      visitorID INTEGER,
      name TEXT,
      visitorName TEXT,
      phoneNumber TEXT,
      roomID INTEGER,
      checkInTime DATETIME,
      checkOutTime DATETIME,
      duration INTEGER,
      FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE SET NULL,
      FOREIGN KEY (roomID) REFERENCES room(roomID) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS alert_logs (
      logID INTEGER PRIMARY KEY AUTOINCREMENT,
      alertType TEXT NOT NULL,
      status TEXT,
      code TEXT NOT NULL,
      meaning TEXT,
      description TEXT,
      roomID INTEGER,
      roomName TEXT,
      createdAt DATETIME NOT NULL,
      FOREIGN KEY (roomID) REFERENCES room(roomID) ON DELETE SET NULL
    );
    CREATE TABLE IF NOT EXISTS threshold_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      occupancyPercent INTEGER NOT NULL,
      maxTemperature REAL NOT NULL,
      updatedAt DATETIME NOT NULL
    );
    CREATE TABLE IF NOT EXISTS telegram_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      adminChatId TEXT,
      staffChatId TEXT,
      monitorChatId TEXT,
      updatedAt DATETIME NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workingHoursLog (
      logID INTEGER PRIMARY KEY AUTOINCREMENT,
      staffID INTEGER NOT NULL,
      visitorID INTEGER NOT NULL,
      appointmentID INTEGER,
      checkInTime DATETIME NOT NULL,
      checkOutTime DATETIME,
      hoursWorked REAL DEFAULT 0,
      difficulty TEXT DEFAULT 'Low' CHECK(difficulty IN ('Low', 'Medium', 'High')),
      FOREIGN KEY (staffID) REFERENCES staff(staffID) ON DELETE CASCADE,
      FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
      FOREIGN KEY (appointmentID) REFERENCES appointments(appointmentID) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS animal_types (
      animalID INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      minSafeTemperature REAL NOT NULL,
      maxSafeTemperature REAL NOT NULL,
      createdAt DATETIME NOT NULL
    );
  `;
}

async function initializeDatabase() {
  try {
    const db = await openDatabase(); // makes sure db is opened before proceeding
    const schema = getSchema();

    const statements = schema
      .split(";") //splits schemas into individual statements
      .map((stmt) => stmt.trim()) // trims whitespace
      .filter((stmt) => stmt.length > 0 && !stmt.startsWith("--")); // filters out empty statements and comments

    // execute each statement
    for (const statement of statements) {
      await new Promise((resolve, reject) => {
        db.run(statement, (err) => {
          if (err) {
            console.error("Error with the following statement:", err);
            reject(err);
          } else {
            resolve();
          }
        });
      });
    }

    await ensureStaffColumns(db);
    await ensureVisitorLogsColumns(db);
    await ensureTemperatureLogsColumns(db);
    await ensurePicoSensorLogsColumns(db);
    await ensureAlertLogsSchema(db);
    await ensureWorkingHoursSchema(db);
    await ensureAppointmentsColumns(db);
    await ensureVisitorLogsColumns(db);
    await ensureTemperatureLogsColumns(db);
    await ensureVisitorsColumns(db);
    await ensureRoomColumns(db);
    await ensureAppointmentsStaffNullable(db);

    console.log("Database initialised successfully");
    return true;
  } catch (error) {
    console.error("Error initialising database:", error);
    throw error;
  }
}

async function ensureVisitorLogsColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(visitor_logs)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (name, definition) => {
    if (existing.has(name)) return;
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE visitor_logs ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  await addColumn("name", "name TEXT");
  await addColumn("visitorName", "visitorName TEXT");
  await addColumn("phoneNumber", "phoneNumber TEXT");
  await addColumn("checkInTime", "checkInTime DATETIME");
  await addColumn("checkOutTime", "checkOutTime DATETIME");
  await addColumn("duration", "duration INTEGER");
  await addColumn("appointmentID", "appointmentID INTEGER");
}

async function ensureStaffColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(staff)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (definition) => {
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE staff ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  if (!existing.has("email")) {
    await addColumn("email TEXT");
  }
  if (!existing.has("branchName")) {
    await addColumn("branchName TEXT");
  }
  if (!existing.has("notAvailable")) {
    await addColumn("notAvailable INTEGER DEFAULT 0");
  }
}

async function ensureAppointmentsColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(appointments)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (definition) => {
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE appointments ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  if (!existing.has("startTime")) {
    await addColumn("startTime TEXT");
  }
  if (!existing.has("endTime")) {
    await addColumn("endTime TEXT");
  }
}

async function ensureVisitorsColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(visitors)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (definition) => {
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE visitors ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  if (!existing.has("isPrivate")) {
    await addColumn("isPrivate INTEGER DEFAULT 0");
  }
}

async function ensureRoomColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(room)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (definition) => {
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE room ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  if (!existing.has("animalID")) {
    await addColumn("animalID INTEGER");
  }
}

//migration to allow NULL staffID for zoo sessions because they use roomID instead)
async function ensureAppointmentsStaffNullable(db) {
  //the function just checks if the staffID columns is NULL or not and if not it migrates the table to allow NULL values for staffID
  //since we don't include staffID in Zoo sessions
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(appointments)", (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });

  const staffIdCol = columns.find((col) => col.name === "staffID");
  if (staffIdCol && staffIdCol.notnull === 1) {
    console.log("Migrating appointments table to allow NULL staffID...");
    await new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        db.run(`CREATE TABLE appointments_new (
          appointmentID INTEGER PRIMARY KEY AUTOINCREMENT,
          visitorID INTEGER NOT NULL,
          staffID INTEGER,
          roomID INTEGER,
          appointmentDate DATETIME NOT NULL,
          startTime TEXT,
          endTime TEXT,
          duration INTEGER DEFAULT 30,
          appointmentType TEXT,
          status TEXT DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'in-progress', 'completed', 'cancelled', 'no-show')),
          FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
          FOREIGN KEY (staffID) REFERENCES staff(staffID) ON DELETE CASCADE,
          FOREIGN KEY (roomID) REFERENCES room (roomID) ON DELETE SET NULL
        )`);
        db.run(`INSERT INTO appointments_new SELECT * FROM appointments`);
        db.run("DROP TABLE appointments");
        db.run("ALTER TABLE appointments_new RENAME TO appointments", (err) => {
          if (err) {
            db.run("ROLLBACK");
            reject(err);
          } else {
            db.run("COMMIT", (err) => {
              if (err) reject(err);
              else {
                console.log("Appointments table migrated successfully");
                resolve();
              }
            });
          }
        });
      });
    });
  }
}

async function ensureTemperatureLogsColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(temperature_logs)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  if (!existing.has("createdAt")) {
    await new Promise((resolve, reject) => {
      db.run(
        "ALTER TABLE temperature_logs ADD COLUMN createdAt DATETIME",
        (err) => {
          if (err) reject(err);
          else resolve();
        },
      );
    });
  }
}

async function ensurePicoSensorLogsColumns(db) {
  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(pico_sensor_logs)", (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows || []);
      }
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (name, definition) => {
    if (existing.has(name)) return;
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE pico_sensor_logs ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  await addColumn("humidity", "humidity REAL");
  await addColumn("pressure", "pressure REAL");
  await addColumn("soundLevel", "soundLevel INTEGER");
  await addColumn("lightR", "lightR INTEGER");
  await addColumn("lightG", "lightG INTEGER");
  await addColumn("lightB", "lightB INTEGER");
  await addColumn("lightC", "lightC INTEGER");
  await addColumn("createdAt", "createdAt DATETIME");
}

async function ensureWorkingHoursSchema(db) {
  try {
    const currentSchema = await new Promise((resolve, reject) => {
      db.get(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='workingHoursLog'",
        (err, row) => {
          if (err) reject(err);
          else resolve(row?.sql || "");
        },
      );
    });

    const columns = await new Promise((resolve, reject) => {
      db.all("PRAGMA table_info(workingHoursLog)", (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows || []);
        }
      });
    });

    if (columns.length === 0) {
      return;
    }

    const checkOutColumn = columns.find((col) => col.name === "checkOutTime");
    if (checkOutColumn && checkOutColumn.notnull === 1) {
      console.log("Migration: Fixing workingHoursLog table schema...");
      await new Promise((resolve, reject) => {
        db.run("DROP TABLE IF EXISTS workingHoursLog", (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      await new Promise((resolve, reject) => {
        db.run(
          `CREATE TABLE workingHoursLog (
            logID INTEGER PRIMARY KEY AUTOINCREMENT,
            staffID INTEGER NOT NULL,
            visitorID INTEGER NOT NULL,
            appointmentID INTEGER,
            checkInTime DATETIME NOT NULL,
            checkOutTime DATETIME,
            hoursWorked REAL DEFAULT 0,
            difficulty TEXT DEFAULT 'Low' CHECK(difficulty IN ('Low', 'Medium', 'High')),
            FOREIGN KEY (staffID) REFERENCES staff(staffID) ON DELETE CASCADE,
            FOREIGN KEY (visitorID) REFERENCES visitors(visitorID) ON DELETE CASCADE,
            FOREIGN KEY (appointmentID) REFERENCES appointments(appointmentID) ON DELETE SET NULL
          )`,
          (err) => {
            if (err) reject(err);
            else {
              console.log("Migration: workingHoursLog table fixed");
              resolve();
            }
          },
        );
      });
    }
  } catch (error) {
    console.error("Error ensuring workingHoursLog schema:", error);
  }
}

async function ensureAlertLogsSchema(db) {
  const table = await new Promise((resolve, reject) => {
    db.get(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='alert_logs'",
      (err, row) => {
        if (err) reject(err);
        else resolve(row || null);
      },
    );
  });

  if (!table) {
    await new Promise((resolve, reject) => {
      db.run(
        `
        CREATE TABLE IF NOT EXISTS alert_logs (
          logID INTEGER PRIMARY KEY AUTOINCREMENT,
          alertType TEXT NOT NULL,
          status TEXT,
          code TEXT NOT NULL,
          meaning TEXT,
          description TEXT,
          roomID INTEGER,
          roomName TEXT,
          createdAt DATETIME NOT NULL,
          FOREIGN KEY (roomID) REFERENCES room(roomID) ON DELETE SET NULL
        )
        `,
        (err) => {
          if (err) reject(err);
          else resolve();
        },
      );
    });
    return;
  }

  const columns = await new Promise((resolve, reject) => {
    db.all("PRAGMA table_info(alert_logs)", (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });

  const existing = new Set(columns.map((column) => column.name));
  const addColumn = async (name, definition) => {
    if (existing.has(name)) return;
    await new Promise((resolve, reject) => {
      db.run(`ALTER TABLE alert_logs ADD COLUMN ${definition}`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  await addColumn("alertType", "alertType TEXT");
  await addColumn("status", "status TEXT");
  await addColumn("code", "code TEXT");
  await addColumn("meaning", "meaning TEXT");
  await addColumn("description", "description TEXT");
  await addColumn("roomID", "roomID INTEGER");
  await addColumn("roomName", "roomName TEXT");
  await addColumn("createdAt", "createdAt DATETIME");
}

async function executeQuery(sql, params = []) {
  // executes a raw SQL SELECT query
  try {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        // use db.all to get all rows
        if (err) {
          console.error("Error executing query:", err);
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  } catch (error) {
    console.error("Error executing query:", error);
    throw error;
  }
}

async function executeStatement(sql, params = []) {
  // executes a raw SQL statement (INSERT, UPDATE, DELETE)
  try {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      db.run(sql, params, function (err) {
        if (err) {
          console.error("Error executing statement:", err);
          reject(err);
        } else {
          resolve({
            lastInsertRowId: this.lastID,
            changes: this.changes,
          });
        }
      });
    });
  } catch (error) {
    console.error("Error executing statement:", error);
    throw error;
  }
}

async function closeDatabase() {
  // closes the db connection so that resources are freed
  if (database) {
    return new Promise((resolve, reject) => {
      database.close((err) => {
        if (err) {
          reject(err);
        } else {
          database = null;
          console.log("Database closed");
          resolve();
        }
      });
    });
  }
}

async function resetDatabase() {
  // drops all tables and re-initializes the database to clean the it
  try {
    const db = await openDatabase();

    const dropStatements = `
      DROP TABLE IF EXISTS workingHoursLog;
      DROP TABLE IF EXISTS appointments;
      DROP TABLE IF EXISTS waiting_list;
      DROP TABLE IF EXISTS visitors;
      DROP TABLE IF EXISTS alert_logs;
      DROP TABLE IF EXISTS location;
      DROP TABLE IF EXISTS staff;
      DROP TABLE IF EXISTS room;
      DROP TABLE IF EXISTS maps;
      DROP TABLE IF EXISTS branches;
    `;

    const statements = dropStatements
      .split(";")
      .map((stmt) => stmt.trim())
      .filter((stmt) => stmt.length > 0);

    for (const statement of statements) {
      await new Promise((resolve, reject) => {
        db.run(statement, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }

    console.log("Database reset successfully");
    await initializeDatabase();
  } catch (error) {
    console.error("Error resetting database:", error);
    throw error;
  }
}

// module.exports exports all the database functions so other files can import them
module.exports = {
  openDatabase,
  initializeDatabase,
  executeQuery,
  executeStatement,
  closeDatabase,
  resetDatabase,
  clearAllData,
};
