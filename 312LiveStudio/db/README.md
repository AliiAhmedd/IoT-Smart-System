# Hospital Smart System Database

SQLite database implementation for the Hospital Smart System with comprehensive DAO layer.

## Database Structure

### Tables

#### 1. **maps**
Stores hospital map/layout information.
- `mapID` (PK): Unique map identifier
- `mapName`: Name of the map
- `rows`: Number of rows in the grid
- `columns`: Number of columns in the grid
- `description`: Optional description
- `createdAt`, `updatedAt`: Timestamps

#### 2. **wards**
Stores room/ward information.
- `roomID` (PK): Unique room identifier
- `roomName`: Name of the room/ward
- `maxOccupancy`: Maximum capacity
- `currentOccupancy`: Current number of patients
- `size`: Room size in square meters
- `numberOfNurses`: Number of assigned nurses
- `nurseNames`: Comma-separated nurse names
- `mapID` (FK): Reference to maps table
- `gridRow`, `gridColumn`: Position on map grid
- `roomType`: Type ('ICU', 'emergency', 'general', 'operating')
- `isActive`: Active status (1 or 0)
- `createdAt`, `updatedAt`: Timestamps

#### 3. **staff**
Stores hospital staff information (nurses, doctors, admins).
- `staffID` (PK): Unique staff identifier
- `firstName`, `lastName`: Staff name
- `staffType`: Type ('nurse', 'doctor', 'admin')
- `email`: Email address (unique)
- `phoneNumber`: Phone number
- `specialization`: For doctors (e.g., 'Cardiology')
- `currentRoomID` (FK): Current location
- `isAvailable`: Availability status (1 or 0)
- `shiftStart`, `shiftEnd`: Shift times
- `createdAt`, `updatedAt`: Timestamps

#### 4. **visitors**
Stores patient/visitor information.
- `visitorID` (PK): Unique visitor identifier
- `firstName`, `lastName`: Visitor name
- `email`, `phoneNumber`: Contact information
- `dateOfBirth`: Date of birth
- `address`: Address
- `emergencyContact`, `emergencyPhone`: Emergency contact info
- `assignedNurseID` (FK): Assigned nurse
- `assignedDoctorID` (FK): Assigned doctor
- `currentRoomID` (FK): Current room location
- `admissionDate`, `dischargeDate`: Admission/discharge dates
- `medicalCondition`: Current condition
- `bloodType`: Blood type
- `allergies`: Known allergies
- `notes`: Additional notes
- `isActive`: Active patient status (1 or 0)
- `createdAt`, `updatedAt`: Timestamps

#### 5. **waiting_list**
Stores waiting queue for staff members.
- `waitingID` (PK): Unique waiting list entry
- `visitorID` (FK): Reference to visitor
- `requestedStaffID` (FK): Requested staff member
- `urgency`: Priority level (1-5, 1 being highest)
- `reason`: Reason for request
- `requestedAt`: Request timestamp
- `estimatedWaitTime`: Estimated wait in minutes
- `status`: Current status ('waiting', 'in-progress', 'completed', 'cancelled')
- `completedAt`: Completion timestamp
- `notes`: Additional notes

#### 6. **appointments**
Stores scheduled appointments.
- `appointmentID` (PK): Unique appointment identifier
- `visitorID` (FK): Reference to visitor
- `staffID` (FK): Reference to staff member
- `roomID` (FK): Room for appointment
- `appointmentDate`: Scheduled date/time
- `duration`: Duration in minutes
- `appointmentType`: Type of appointment
- `status`: Current status
- `notes`: Additional notes
- `createdAt`, `updatedAt`: Timestamps

## Installation

The database package `expo-sqlite` has been installed. The required dependencies are:
- `expo-sqlite`
- `expo-file-system`
- `expo-asset`

## Usage

### Initialize Database

```javascript
import { initializeDatabase } from './db/db';

// Initialize database with schema on app start
async function setupDatabase() {
  try {
    await initializeDatabase();
    console.log('Database ready');
  } catch (error) {
    console.error('Database initialization failed:', error);
  }
}
```

### Using DAOs

```javascript
import { MapDAO, WardDAO, VisitorDAO, StaffDAO, WaitingListDAO } from './db/dao';

// Example: Create a new map
const map = await MapDAO.createMap({
  mapName: 'Emergency Floor',
  rows: 8,
  columns: 12,
  description: 'Emergency department layout'
});

// Example: Get all available wards
const availableWards = await WardDAO.getAvailableWards('ICU');

// Example: Create a new visitor
const visitor = await VisitorDAO.createVisitor({
  firstName: 'John',
  lastName: 'Doe',
  phoneNumber: '555-1234',
  dateOfBirth: '1990-05-15',
  medicalCondition: 'Observation',
  bloodType: 'A+'
});

// Example: Add visitor to waiting list
const waitingEntry = await WaitingListDAO.addToWaitingList({
  visitorID: visitor.visitorID,
  requestedStaffID: 3,
  urgency: 1,
  reason: 'Emergency consultation',
  estimatedWaitTime: 10
});

// Example: Get staff workload
const workload = await StaffDAO.getStaffWorkload(staffID);
```

## DAO Methods Summary

### MapDAO
- `getAllMaps()` - Get all maps
- `getMapById(mapID)` - Get map by ID
- `createMap(mapData)` - Create new map
- `updateMap(mapID, updates)` - Update map
- `deleteMap(mapID)` - Delete map
- `getWardsByMap(mapID)` - Get wards in map
- `getMapWithLayout(mapID)` - Get map with grid layout
- `getMapStatistics(mapID)` - Get map statistics

### WardDAO
- `getAllWards(filters)` - Get all wards with filters
- `getWardById(roomID)` - Get ward by ID
- `createWard(wardData)` - Create new ward
- `updateWard(roomID, updates)` - Update ward
- `deleteWard(roomID)` - Delete ward
- `getVisitorsInWard(roomID)` - Get visitors in ward
- `getStaffInWard(roomID)` - Get staff in ward
- `updateOccupancy(roomID, change)` - Update occupancy
- `getAvailableWards(roomType)` - Get available wards
- `getWardStatistics(roomID)` - Get ward statistics
- `hasCapacity(roomID, required)` - Check capacity
- `assignNurses(roomID, nurseNames)` - Assign nurses

### VisitorDAO
- `getAllVisitors(filters)` - Get all visitors
- `getVisitorById(visitorID)` - Get visitor by ID
- `createVisitor(visitorData)` - Create new visitor
- `updateVisitor(visitorID, updates)` - Update visitor
- `deleteVisitor(visitorID)` - Soft delete visitor
- `dischargeVisitor(visitorID)` - Discharge visitor
- `admitToRoom(visitorID, roomID)` - Admit to room
- `transferToRoom(visitorID, newRoomID)` - Transfer visitor
- `assignNurse(visitorID, nurseID)` - Assign nurse
- `assignDoctor(visitorID, doctorID)` - Assign doctor
- `getVisitorHistory(visitorID)` - Get visitor history
- `searchVisitors(searchTerm)` - Search by name/phone
- `getActiveVisitors()` - Get active visitors
- `getVisitorStatistics()` - Get statistics

### StaffDAO
- `getAllStaff(filters)` - Get all staff
- `getStaffById(staffID)` - Get staff by ID
- `createStaff(staffData)` - Create new staff
- `updateStaff(staffID, updates)` - Update staff
- `deleteStaff(staffID)` - Delete staff
- `updateLocation(staffID, roomID)` - Update location
- `updateAvailability(staffID, isAvailable)` - Update availability
- `getNurses(availableOnly)` - Get nurses
- `getDoctors(availableOnly, specialization)` - Get doctors
- `getAdmins()` - Get admins
- `getAssignedVisitors(staffID, type)` - Get assigned visitors
- `getStaffWorkload(staffID)` - Get workload stats
- `findAvailableStaff(type, specialization)` - Find available staff
- `searchStaff(searchTerm)` - Search by name
- `getStaffSchedule(date)` - Get staff schedule
- `getStaffStatistics()` - Get statistics
- `getStaffByEmail(email)` - Get staff by email

### WaitingListDAO
- `getAllWaitingEntries(filters)` - Get all entries
- `getWaitingEntryById(waitingID)` - Get entry by ID
- `addToWaitingList(waitingData)` - Add to waiting list
- `updateWaitingEntry(waitingID, updates)` - Update entry
- `startProcessing(waitingID)` - Start processing
- `completeEntry(waitingID, notes)` - Complete entry
- `cancelEntry(waitingID, reason)` - Cancel entry
- `deleteWaitingEntry(waitingID)` - Delete entry
- `getStaffQueue(staffID, status)` - Get staff queue
- `getNextInQueue(staffID)` - Get next in queue
- `getStaffLocation(staffID)` - Get staff location
- `getWaitingListStatistics()` - Get statistics
- `getQueuePosition(waitingID)` - Get queue position
- `updateUrgency(waitingID, urgency)` - Update urgency
- `getHighPriorityEntries()` - Get high priority entries

## Sample Data

The schema includes sample data for testing:
- 1 hospital map (10x10 grid)
- 4 sample wards (Emergency, ICU, General, Operating)
- 6 staff members (nurses, doctors, admin)
- 3 sample visitors
- 3 waiting list entries

## Best Practices

1. **Always initialize the database** before using any DAO methods
2. **Use transactions** for operations that modify multiple tables
3. **Handle errors** appropriately with try-catch blocks
4. **Close database connections** when the app is closing (optional, handled automatically)
5. **Use filters** in DAO methods to optimize queries
6. **Validate data** before inserting/updating

## Error Handling

```javascript
try {
  const visitor = await VisitorDAO.createVisitor(visitorData);
  console.log('Visitor created:', visitor);
} catch (error) {
  if (error.message.includes('constraint')) {
    console.error('Data validation error:', error);
  } else {
    console.error('Database error:', error);
  }
}
```

## Database Maintenance

```javascript
import { resetDatabase, closeDatabase } from './db/db';

// Reset database (deletes all data and recreates tables)
await resetDatabase();

// Close database connection
await closeDatabase();
```
