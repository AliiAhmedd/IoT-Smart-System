const request = require('supertest');
const app = require('../backend/webserver');
const { executeQuery, executeStatement } = require('../backend/db/db');

//test1: API Working Hours Endpoint, verifies the API returns staff working hours for today with all required fields (staffID, staffName, totalHours, difficulty counts)
async function test_APIWorkingHoursEndpoint() {
    
    const response = await request(app)
        .get('/api/working-hours/today')
        .expect('Content-Type', /json/)
        .expect(200);
    
    expect(Array.isArray(response.body)).toBe(true);
    
    if (response.body.length > 0) {
        const record = response.body[0];
        expect(record).toHaveProperty('staffID');
        expect(record).toHaveProperty('staffName');
        expect(record).toHaveProperty('totalHours');
        expect(record).toHaveProperty('lowCount');
        expect(record).toHaveProperty('mediumCount');
        expect(record).toHaveProperty('highCount');
        expect(typeof record.totalHours).toBe('number');
    }
}

//test2: Waiting Area Assignment when Room Occupancy Full
async function test_WaitingAreaAssignmentOccupancyFull() {
    
    //get a test room and fill it to capacity
    const room = await executeQuery('SELECT roomID, maxOccupancy FROM room WHERE roomID != 79 LIMIT 1');
    const targetRoom = room[0];
    
    //set room to max capacity
    await executeStatement(
        'UPDATE room SET currentOccupancy = maxOccupancy WHERE roomID = ?',
        [targetRoom.roomID]
    );
    
    //create a test visitor
    const visitorResult = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Test Visitor Occupancy', 'Test Condition']
    );
    const visitorID = visitorResult.lastInsertRowId;
    
    //attempt to check in to full room - should redirect to waiting area
    await request(app)
        .post('/api/visitors/check-in')
        .send({
            visitorId: visitorID,
            roomId: targetRoom.roomID
        });
    
    //should be placed in waiting area (room 79) or rejected
    const visitor = await executeQuery('SELECT currentRoomID FROM visitors WHERE visitorID = ?', [visitorID]);
    
    expect([79, null]).toContain(visitor[0].currentRoomID);
    
    // Cleanup
    await executeStatement('DELETE FROM visitors WHERE visitorID = ?', [visitorID]);
}

//test3: Waiting Area Assignment - Staff Busy
async function test_WaitingAreaAssignmentStaffBusy() {
    
    //create a staff member with unique email
    const uniqueEmail = `busystaff${Date.now()}@hospital.com`;
    const staffResult = await executeStatement(
        'INSERT INTO staff (name, email, staffType) VALUES (?, ?, ?)',
        ['Dr. Busy Staff', uniqueEmail, 'Doctor']
    );
    const staffID = staffResult.lastInsertRowId;

    //get today's date for appointments
    const today = new Date().toISOString();

    //create first visitor for first appointment
    const visitor1Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Visitor Staff Test 1', 'Test Condition 1']
    );
    const visitorID1 = visitor1Result.lastInsertRowId;

    //create second visitor for second appointment
    const visitor2Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Visitor Staff Test 2', 'Test Condition 2']
    );
    const visitorID2 = visitor2Result.lastInsertRowId;

    //create first appointment for this staff
    const apt1Result = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitorID1, staffID, 45, today, 60, 'Consultation', 'scheduled']
    );
    const appointmentID1 = apt1Result.lastInsertRowId;

    //create second appointment for the same staff
    const apt2Result = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitorID2, staffID, 45, today, 60, 'Consultation', 'scheduled']
    );
    const appointmentID2 = apt2Result.lastInsertRowId;

    //check in first visitor should succeed and mark staff as busy
    await request(app)
        .post('/api/visitors/check-in')
        .send({
            name: 'Visitor Staff Test 1',
            phoneNumber: '555-0001',
            roomId: 45,
            appointmentId: appointmentID1
        });

    //first visitor should be assigned to room 45 (check by name since check-in looks up by name)
    const visitor1Check = await executeQuery('SELECT currentRoomID FROM visitors WHERE name = ?', ['Visitor Staff Test 1']);
    expect(visitor1Check[0].currentRoomID).toBe(45);
    
    //mark staff as unavailable to simulate busy status
    await executeStatement('UPDATE staff SET notAvailable = 1, currentRoomID = 45 WHERE staffID = ?', [staffID]);

    //verify staff is now marked as busy
    const staffCheck = await executeQuery('SELECT notAvailable, currentRoomID FROM staff WHERE staffID = ?', [staffID]);
    expect(staffCheck[0].notAvailable).toBe(1);

    //check in second visitor with same staff - should redirect to waiting area
    await request(app)
        .post('/api/visitors/check-in')
        .send({
            name: 'Visitor Staff Test 2',
            phoneNumber: '555-0002',
            roomId: 45,
            appointmentId: appointmentID2
        });

    //second visitor should be in waiting area (roomID 79)
    const visitor2Check = await executeQuery('SELECT currentRoomID FROM visitors WHERE name = ?', ['Visitor Staff Test 2']);
    expect(visitor2Check[0].currentRoomID).toBe(79); 

    //cleanup the db entries
    await executeStatement('DELETE FROM appointments WHERE appointmentID IN (?, ?)', [appointmentID1, appointmentID2]);
    await executeStatement('DELETE FROM visitors WHERE name IN (?, ?)', ['Visitor Staff Test 1', 'Visitor Staff Test 2']);
    await executeStatement('DELETE FROM staff WHERE staffID = ?', [staffID]);
}

// describe basically just wraps the tests together and gives a name to the test suite/report
describe('Integration Tests', () => {
    beforeAll(async () => {
        process.env.DB_KEY = 'Group4IsTheBest';
    });

    afterAll(async () => {
        // Give time for async operations to complete
        await new Promise(resolve => setTimeout(resolve, 500));
    });

    test('API Working Hours Endpoint', async () => {
        await test_APIWorkingHoursEndpoint();
    });

    test('Waiting Area Assignment - Room Occupancy Full', async () => {
        await test_WaitingAreaAssignmentOccupancyFull();
    });

    test('Waiting Area Assignment - Staff Busy', async () => {
        await test_WaitingAreaAssignmentStaffBusy();
    });
});
