const WorkingHoursDAO = require('../backend/db/dao/WorkingHoursDAO');
const { initializeDatabase } = require('../backend/db/db');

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

// describe basically just wraps the tests together and gives a name to the test suite/report
describe('WorkingHoursDAO Tests', () => {
  test('should successfully log working hours', async () => {
    await workingHoursTest();
  });

  test('should aggregate working hours by day', async () => {
    await workingHoursByDayTests();
  });
});