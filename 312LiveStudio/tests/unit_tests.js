const WorkingHoursDAO = require('../backend/db/dao/WorkingHoursDAO');
const AnimalTypeDAO = require('../backend/db/dao/AnimalTypeDAO');
const { initializeDatabase, executeQuery, executeStatement } = require('../backend/db/db');

async function workingHoursTest() {
  //make sure to set the DB_KEY environment befor tests are run
  process.env.DB_KEY = 'Group4IsTheBest';
  await initializeDatabase();

  //test1: should successfully log working hours with all required fields
  const data = {
    staffID: 1,
    visitorID: 10,
    appointmentID: 5,
    checkInTime: new Date().toISOString(), 
    checkOutTime: new Date(new Date().getTime() + 2 * 60 * 60 * 1000).toISOString(), //2 hours later
    hoursWorked: 2.0,
    difficulty: 'High'
  };
  
  const result = await WorkingHoursDAO.logWorkingHours(data);
  
  expect(result.success).toBe(true);
  expect(result.logID).toBeDefined();
  expect(typeof result.logID).toBe('number');

  //test2: should reject when missing required fields (staffID)
  const data2 = {
    visitorID: 10,
    checkInTime: new Date().toISOString()
    //missing staffID!
  };
  
  const result2 = await WorkingHoursDAO.logWorkingHours(data2);
  
  expect(result2.success).toBe(false);
  expect(result2.error).toBe('Missing required fields');
}

async function workingHoursByDayTests() {
  await WorkingHoursDAO.logWorkingHours({
    staffID: 1,
    visitorID: 10,
    checkInTime: new Date().toISOString(),
    checkOutTime: new Date(new Date().getTime() + 2 * 60 * 60 * 1000).toISOString(),
    hoursWorked: 2.0,
    difficulty: 'High'
  });
  
  await WorkingHoursDAO.logWorkingHours({
    staffID: 1,
    visitorID: 11,
    checkInTime: new Date(new Date().getTime() + 2 * 60 * 60 * 1000).toISOString(),
    checkOutTime: new Date(new Date().getTime() + 3.5 * 60 * 60 * 1000).toISOString(),
    hoursWorked: 1.5,
    difficulty: 'Medium'
  });

  const result = await WorkingHoursDAO.getTodayWorkingHours();
  const staff1 = result.find(r => r.staffID === 1);
  
  expect(staff1).toBeDefined();
  expect(staff1.totalHours).toBeGreaterThanOrEqual(3.5);
  expect(staff1.highCount).toBeGreaterThan(0);
  expect(staff1.mediumCount).toBeGreaterThan(0);
  expect(staff1.staffName).toBeDefined();
}

// Temperature Threshold Retrieval by Animal ID test
async function animalTemperatureThresholdTests() {
  process.env.DB_KEY = 'Group4IsTheBest';
  await initializeDatabase();

  const timestamp = Date.now();

  //test1: Create animal type with temperature thresholds
  const animalType = await AnimalTypeDAO.createAnimalType({
    name: `Test Lion ${timestamp}`,
    minSafeTemperature: 18.0,
    maxSafeTemperature: 28.0
  });

  expect(animalType).toBeDefined();
  expect(animalType.animalID).toBeDefined();
  expect(animalType.minSafeTemperature).toBe(18.0);
  expect(animalType.maxSafeTemperature).toBe(28.0);

  //test2: Retrieve temperature thresholds by room (cage) ID
  //first create a room with this animal type
  const roomResult = await executeStatement(
    `INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID, animalID) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [`Lion Cage Test ${timestamp}`, 5, 0, '{"x":0,"y":0}', 0, 1, animalType.animalID]
  );
  const testRoomID = roomResult.lastInsertRowId;

  //retrieve the animal temperature range for this room
  const roomAnimalData = await AnimalTypeDAO.getAnimalRangeForRoom(testRoomID);

  expect(roomAnimalData).toBeDefined();
  expect(roomAnimalData.animalID).toBe(animalType.animalID);
  expect(roomAnimalData.animalName).toBe(`Test Lion ${timestamp}`);
  expect(roomAnimalData.minSafeTemperature).toBe(18.0);
  expect(roomAnimalData.maxSafeTemperature).toBe(28.0);
  expect(roomAnimalData.roomName).toBe(`Lion Cage Test ${timestamp}`);

  //test3: Test with different animal type 
  const penguinType = await AnimalTypeDAO.createAnimalType({
    name: `Test Penguin ${timestamp}`,
    minSafeTemperature: -5.0,
    maxSafeTemperature: 10.0
  });

  const penguinRoomResult = await executeStatement(
    `INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID, animalID) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [`Penguin Habitat Test ${timestamp}`, 8, 0, '{"x":0,"y":0}', 0, 1, penguinType.animalID]
  );
  const penguinRoomID = penguinRoomResult.lastInsertRowId;

  const penguinRoomData = await AnimalTypeDAO.getAnimalRangeForRoom(penguinRoomID);

  expect(penguinRoomData.minSafeTemperature).toBe(-5.0);
  expect(penguinRoomData.maxSafeTemperature).toBe(10.0);
  expect(penguinRoomData.animalName).toBe(`Test Penguin ${timestamp}`);

  //cleanup
  await executeStatement('DELETE FROM room WHERE roomID IN (?, ?)', [testRoomID, penguinRoomID]);
  await executeStatement('DELETE FROM animal_types WHERE animalID IN (?, ?)', [animalType.animalID, penguinType.animalID]);
}

// describe basically just wraps the tests together and gives a name to the test suite/report
describe('WorkingHoursDAO Tests', () => {
  test('should successfully log working hours', async () => {
    await workingHoursTest();
  });

  test('should aggregate working hours by day', async () => {
    await workingHoursByDayTests();
  });
});

describe('AnimalTypeDAO - Temperature Threshold Tests', () => {
  test('should retrieve min/max temperature thresholds by animal ID via room', async () => {
    await animalTemperatureThresholdTests();
  });
});