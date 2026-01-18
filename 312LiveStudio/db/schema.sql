-- Hospital Smart System Database Schema

CREATE TABLE IF NOT EXISTS maps (
    mapID INTEGER PRIMARY KEY AUTOINCREMENT,
    mapName TEXT NOT NULL,
    rows INTEGER NOT NULL CHECK(rows > 0),
    columns INTEGER NOT NULL CHECK(columns > 0),
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS room (
    roomID INTEGER PRIMARY KEY AUTOINCREMENT,
    roomName TEXT NOT NULL,
    roomTemp INTEGER,
    maxOccupancy INTEGER NOT NULL CHECK(maxOccupancy > 0),
    currentOccupancy INTEGER DEFAULT 0 CHECK(currentOccupancy >= 0),
    size REAL NOT NULL CHECK(size > 0),
    numberOfNurses INTEGER DEFAULT 0 CHECK(numberOfNurses >= 0),
    nurseNames TEXT,
    mapID INTEGER NOT NULL,
    gridRow INTEGER,
    gridColumn INTEGER,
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

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_room_mapID ON room(mapID);
CREATE INDEX IF NOT EXISTS idx_staff_staffType ON staff(staffType);
CREATE INDEX IF NOT EXISTS idx_staff_currentRoom ON staff(currentRoomID);
CREATE INDEX IF NOT EXISTS idx_location_roomId ON location(roomId);
CREATE INDEX IF NOT EXISTS idx_location_staffId ON location(staffId);
CREATE INDEX IF NOT EXISTS idx_visitors_assignedNurse ON visitors(assignedNurseID);
CREATE INDEX IF NOT EXISTS idx_visitors_assignedDoctor ON visitors(assignedDoctorID);
CREATE INDEX IF NOT EXISTS idx_visitors_currentRoom ON visitors(currentRoomID);
CREATE INDEX IF NOT EXISTS idx_visitors_isActive ON visitors(isActive);
CREATE INDEX IF NOT EXISTS idx_waiting_status ON waiting_list(status);
CREATE INDEX IF NOT EXISTS idx_waiting_urgency ON waiting_list(urgency);
CREATE INDEX IF NOT EXISTS idx_waiting_staff ON waiting_list(requestedStaffID);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointmentDate);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
