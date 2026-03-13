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
        [visitorID1, staffID, null, today, 60, 'Consultation', 'scheduled']
    );
    const appointmentID1 = apt1Result.lastInsertRowId;

    //create second appointment for the same staff
    const apt2Result = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitorID2, staffID, null, today, 60, 'Consultation', 'scheduled']
    );
    const appointmentID2 = apt2Result.lastInsertRowId;

    //ensure room 45 has capacity for the test
    await executeStatement('UPDATE room SET currentOccupancy = 0 WHERE roomID = 45');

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

    //second visitor should be in waiting area
    const waitingArea = await executeQuery(
        "SELECT roomID FROM room WHERE roomName = 'Waiting Area' LIMIT 1"
    );
    const waitingAreaID = waitingArea[0].roomID;

    const visitor2Check = await executeQuery('SELECT currentRoomID FROM visitors WHERE name = ?', ['Visitor Staff Test 2']);
    expect(visitor2Check[0].currentRoomID).toBe(waitingAreaID); 

    //cleanup the db entries
    await executeStatement('DELETE FROM appointments WHERE appointmentID IN (?, ?)', [appointmentID1, appointmentID2]);
    await executeStatement('DELETE FROM visitors WHERE name IN (?, ?)', ['Visitor Staff Test 1', 'Visitor Staff Test 2']);
    await executeStatement('DELETE FROM staff WHERE staffID = ?', [staffID]);
}

//test4: Private Photography Session - Adding and Blocking Logic
async function test_PrivatePhotographySessionAdding() {
    //create a zoo keeper staff
    const staffResult = await executeStatement(
        'INSERT INTO staff (name, email, staffType) VALUES (?, ?, ?)',
        ['Zoo Keeper Test', `keeper${Date.now()}@zoo.com`, 'Zoo Keeper']
    );
    const staffID = staffResult.lastInsertRowId;

    //create a cage for private sessions
    const cageResult = await executeStatement(
        'INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID) VALUES (?, ?, ?, ?, ?, ?)',
        ['Tiger Cage Private', 3, 0, '{"x":0,"y":0}', 0, 1]
    );
    const cageID = cageResult.lastInsertRowId;

    const today = new Date().toISOString();

    //create a visitor for private session
    const visitorResult = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition, isPrivate) VALUES (?, ?, ?)',
        ['Private Session Photographer', 'None', 1]
    );
    const visitorID = visitorResult.lastInsertRowId;

    //create a private photography session appointment
    const privateApptResult = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitorID, staffID, cageID, today, 60, 'Private Photography Session', 'scheduled']
    );
    const privateApptID = privateApptResult.lastInsertRowId;

    //verify appointment was created with correct type
    const apptCheck = await executeQuery(
        'SELECT appointmentType FROM appointments WHERE appointmentID = ?',
        [privateApptID]
    );
    expect(apptCheck[0].appointmentType.toLowerCase()).toContain('private');
    expect(apptCheck[0].appointmentType.toLowerCase()).toContain('photography');

    //check-in visitor with private session to empty cage - should succeed
    const response1 = await request(app)
        .post('/api/visitors/check-in')
        .send({
            name: 'Private Session Photographer',
            phoneNumber: '555-PHOTO',
            roomId: cageID,
            appointmentId: privateApptID
        });

    expect(response1.status).toBe(200);

    //verify visitor is in the cage and marked as private
    const privateVisitor = await executeQuery(
        'SELECT visitorID, currentRoomID, isPrivate FROM visitors WHERE name = ?',
        ['Private Session Photographer']
    );
    expect(privateVisitor[0].currentRoomID).toBe(cageID);
    expect(privateVisitor[0].isPrivate).toBe(1);

    //cleanup
    await executeStatement('DELETE FROM visitors WHERE name IN (?, ?)', ['Private Session Photographer', 'Private Session Photographer']);
    await executeStatement('DELETE FROM appointments WHERE appointmentID = ?', [privateApptID]);
    await executeStatement('DELETE FROM room WHERE roomID = ?', [cageID]);
    await executeStatement('DELETE FROM staff WHERE staffID = ?', [staffID]);
}

//test5: Private Photography Session - Blocking Other Visitors
async function test_PrivateSessionBlockingLogic() {
    //create cage
    const cageResult = await executeStatement(
        'INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID) VALUES (?, ?, ?, ?, ?, ?)',
        ['Elephant Cage Private', 5, 0, '{"x":0,"y":0}', 0, 1]
    );
    const cageID = cageResult.lastInsertRowId;

    //create private visitor already in the cage
    const privateVisitorResult = await executeStatement(
        'INSERT INTO visitors (name, currentRoomID, isPrivate) VALUES (?, ?, ?)',
        ['Private Photographer Already Inside', cageID, 1]
    );
    
    //update cage occupancy
    await executeStatement('UPDATE room SET currentOccupancy = 1 WHERE roomID = ?', [cageID]);

    //attempt to check-in regular visitor - should be sent to waiting area
    const response = await request(app)
        .post('/api/visitors/check-in')
        .send({
            name: 'Regular Zoo Visitor Blocked',
            phoneNumber: '555-REGULAR',
            roomId: cageID
        });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('private_session');
    expect(response.body.queued).toBe(true);

    //find waiting area room ID dynamically
    const waitingArea = await executeQuery(
        "SELECT roomID FROM room WHERE roomName = 'Waiting Area' LIMIT 1"
    );
    const waitingAreaID = waitingArea[0].roomID;

    //verify regular visitor was sent to waiting area
    const blockedVisitor = await executeQuery(
        'SELECT currentRoomID FROM visitors WHERE name = ?',
        ['Regular Zoo Visitor Blocked']
    );
    expect(blockedVisitor[0].currentRoomID).toBe(waitingAreaID);

    //cleanup
    await executeStatement('DELETE FROM visitors WHERE name IN (?, ?)', 
        ['Private Photographer Already Inside', 'Regular Zoo Visitor Blocked']);
    await executeStatement('DELETE FROM room WHERE roomID = ?', [cageID]);
}

//test6: Private Session Needs Empty Cage
async function test_PrivateSessionNeedsEmptyCage() {
    const staffResult = await executeStatement(
        'INSERT INTO staff (name, email, staffType) VALUES (?, ?, ?)',
        ['Zoo Keeper Empty Test', `keeperempty${Date.now()}@zoo.com`, 'Zoo Keeper']
    );
    const staffID = staffResult.lastInsertRowId;

    const cageResult = await executeStatement(
        'INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID) VALUES (?, ?, ?, ?, ?, ?)',
        ['Giraffe Cage Already Occupied', 4, 0, '{"x":0,"y":0}', 0, 1]
    );
    const cageID = cageResult.lastInsertRowId;

    //add regular visitor to cage first
    await executeStatement(
        'INSERT INTO visitors (name, currentRoomID, isPrivate) VALUES (?, ?, ?)',
        ['Regular Visitor Already There', cageID, 0]
    );
    await executeStatement('UPDATE room SET currentOccupancy = 1 WHERE roomID = ?', [cageID]);

    const today = new Date().toISOString();

    //create visitor for private photography
    const visitorResult = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition, isPrivate) VALUES (?, ?, ?)',
        ['Private Photographer Needs Empty', 'None', 1]
    );
    const privateVisitorID = visitorResult.lastInsertRowId;

    //create private photography appointment
    const privateApptResult = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [privateVisitorID, staffID, cageID, today, 60, 'Private Photography', 'scheduled']
    );
    const privateApptID = privateApptResult.lastInsertRowId;

    //try to check-in private session visitor to occupied cage
    const response = await request(app)
        .post('/api/visitors/check-in')
        .send({
            name: 'Private Photographer Needs Empty',
            phoneNumber: '555-EMPTY',
            roomId: cageID,
            appointmentId: privateApptID
        });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('private_session_needs_empty');
    expect(response.body.queued).toBe(true);

    //find waiting area room ID dynamically
    const waitingArea = await executeQuery(
        "SELECT roomID FROM room WHERE roomName = 'Waiting Area' LIMIT 1"
    );
    const waitingAreaID = waitingArea[0].roomID;

    //verify private photographer sent to waiting area
    const privatePhotographer = await executeQuery(
        'SELECT currentRoomID, isPrivate FROM visitors WHERE name = ?',
        ['Private Photographer Needs Empty']
    );
    expect(privatePhotographer[0].currentRoomID).toBe(waitingAreaID);
    expect(privatePhotographer[0].isPrivate).toBe(1);

    //cleanup
    await executeStatement('DELETE FROM visitors WHERE name IN (?, ?)', 
        ['Regular Visitor Already There', 'Private Photographer Needs Empty']);
    await executeStatement('DELETE FROM appointments WHERE appointmentID = ?', [privateApptID]);
    await executeStatement('DELETE FROM room WHERE roomID = ?', [cageID]);
    await executeStatement('DELETE FROM staff WHERE staffID = ?', [staffID]);
}

//test7: Working Hours Complexity Changes with Occupancy
async function test_WorkingHoursComplexityDynamicOccupancy() {
    //create zoo keeper staff
    const staffResult = await executeStatement(
        'INSERT INTO staff (name, email, staffType) VALUES (?, ?, ?)',
        ['Zoo Keeper Dynamic Test', `dynamic${Date.now()}@zoo.com`, 'Zoo Keeper']
    );
    const staffID = staffResult.lastInsertRowId;

    //create cage with max occupancy 6, starting empty
    const cageResult = await executeStatement(
        'INSERT INTO room (roomName, maxOccupancy, currentOccupancy, position, numberOfNurses, mapID) VALUES (?, ?, ?, ?, ?, ?)',
        ['Monkey Cage Dynamic', 6, 0, '{"x":0,"y":0}', 0, 1]
    );
    const cageID = cageResult.lastInsertRowId;

    const today = new Date().toISOString();
    const appointmentIDs = [];
    const visitorNames = [];

    //check in 5 visitors one by one and verify staff's working hours difficulty changes dynamically
    //visitor 1: 0→1 occupancy (1/6 = 16.7%) → Low difficulty
    const visitor1Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Dynamic Test Visitor 1', 'None']
    );
    const appt1 = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitor1Result.lastInsertRowId, staffID, cageID, today, 30, 'Zoo Session', 'scheduled']
    );
    appointmentIDs.push(appt1.lastInsertRowId);
    visitorNames.push('Dynamic Test Visitor 1');

    await request(app).post('/api/visitors/check-in').send({
        name: 'Dynamic Test Visitor 1',
        phoneNumber: '590284',
        roomId: cageID,
        appointmentId: appt1.lastInsertRowId
    });

    let log1 = await executeQuery(
        'SELECT difficulty FROM workingHoursLog WHERE appointmentID = ? AND staffID = ?',
        [appt1.lastInsertRowId, staffID]
    );
    expect(log1[0].difficulty).toBe('Low');

    //visitor 2: 1→2 occupancy (2/6 = 33.3%) → Low difficulty (still ≤ 33.3%)
    const visitor2Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Dynamic Test Visitor 2', 'None']
    );
    const appt2 = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitor2Result.lastInsertRowId, staffID, cageID, today, 30, 'Zoo Session', 'scheduled']
    );
    appointmentIDs.push(appt2.lastInsertRowId);
    visitorNames.push('Dynamic Test Visitor 2');

    await request(app).post('/api/visitors/check-in').send({
        name: 'Dynamic Test Visitor 2',
        phoneNumber: '555-002',
        roomId: cageID,
        appointmentId: appt2.lastInsertRowId
    });

    let log2 = await executeQuery(
        'SELECT difficulty FROM workingHoursLog WHERE appointmentID = ? AND staffID = ?',
        [appt2.lastInsertRowId, staffID]
    );
    expect(log2[0].difficulty).toBe('Low');

    //visitor 3: 2→3 occupancy (3/6 = 50%) → Medium difficulty
    const visitor3Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Dynamic Test Visitor 3', 'None']
    );
    const appt3 = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitor3Result.lastInsertRowId, staffID, cageID, today, 30, 'Zoo Session', 'scheduled']
    );
    appointmentIDs.push(appt3.lastInsertRowId);
    visitorNames.push('Dynamic Test Visitor 3');

    await request(app).post('/api/visitors/check-in').send({
        name: 'Dynamic Test Visitor 3',
        phoneNumber: '555-003',
        roomId: cageID,
        appointmentId: appt3.lastInsertRowId
    });

    let log3 = await executeQuery(
        'SELECT difficulty FROM workingHoursLog WHERE appointmentID = ? AND staffID = ?',
        [appt3.lastInsertRowId, staffID]
    );
    expect(log3[0].difficulty).toBe('Medium');

    //visitor 4: 3→4 occupancy (4/6 = 66.7%) → Medium difficulty (still ≤ 66.7%)
    const visitor4Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Dynamic Test Visitor 4', 'None']
    );
    const appt4 = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitor4Result.lastInsertRowId, staffID, cageID, today, 30, 'Zoo Session', 'scheduled']
    );
    appointmentIDs.push(appt4.lastInsertRowId);
    visitorNames.push('Dynamic Test Visitor 4');

    await request(app).post('/api/visitors/check-in').send({
        name: 'Dynamic Test Visitor 4',
        phoneNumber: '555-004',
        roomId: cageID,
        appointmentId: appt4.lastInsertRowId
    });

    let log4 = await executeQuery(
        'SELECT difficulty FROM workingHoursLog WHERE appointmentID = ? AND staffID = ?',
        [appt4.lastInsertRowId, staffID]
    );
    expect(log4[0].difficulty).toBe('Medium');

    //visitor 5: 4→5 occupancy (5/6 = 83.3%) → High difficulty
    const visitor5Result = await executeStatement(
        'INSERT INTO visitors (name, medicalCondition) VALUES (?, ?)',
        ['Dynamic Test Visitor 5', 'None']
    );
    const appt5 = await executeStatement(
        'INSERT INTO appointments (visitorID, staffID, roomID, appointmentDate, duration, appointmentType, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [visitor5Result.lastInsertRowId, staffID, cageID, today, 30, 'Zoo Session', 'scheduled']
    );
    appointmentIDs.push(appt5.lastInsertRowId);
    visitorNames.push('Dynamic Test Visitor 5');

    await request(app).post('/api/visitors/check-in').send({
        name: 'Dynamic Test Visitor 5',
        phoneNumber: '555-005',
        roomId: cageID,
        appointmentId: appt5.lastInsertRowId
    });

    let log5 = await executeQuery(
        'SELECT difficulty FROM workingHoursLog WHERE appointmentID = ? AND staffID = ?',
        [appt5.lastInsertRowId, staffID]
    );
    expect(log5[0].difficulty).toBe('High');

    //verify staff member has 5 working hours entries total
    const allLogs = await executeQuery(
        'SELECT COUNT(*) as count FROM workingHoursLog WHERE staffID = ?',
        [staffID]
    );
    expect(allLogs[0].count).toBe(5);

    //cleanup
    await executeStatement(`DELETE FROM workingHoursLog WHERE staffID = ?`, [staffID]);
    await executeStatement(`DELETE FROM visitors WHERE name IN (?, ?, ?, ?, ?)`, visitorNames);
    await executeStatement(`DELETE FROM appointments WHERE staffID = ?`, [staffID]);
    await executeStatement('DELETE FROM room WHERE roomID = ?', [cageID]);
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

describe('Private Photography Session Tests', () => {
    beforeAll(async () => {
        process.env.DB_KEY = 'Group4IsTheBest';
    });

    afterAll(async () => {
        await new Promise(resolve => setTimeout(resolve, 500));
    });

    test('Private Session - Add and Check-in Successfully', async () => {
        await test_PrivatePhotographySessionAdding();
    });

    test('Private Session - Blocks Regular Visitors', async () => {
        await test_PrivateSessionBlockingLogic();
    });

    test('Private Session - Requires Empty Cage', async () => {
        await test_PrivateSessionNeedsEmptyCage();
    });
});

describe('Working Hours Dynamic Complexity Tests', () => {
    beforeAll(async () => {
        process.env.DB_KEY = 'Group4IsTheBest';
    });

    afterAll(async () => {
        await new Promise(resolve => setTimeout(resolve, 500));
    });

    test('Working Hours - Complexity Changes with Cage Occupancy', async () => {
        await test_WorkingHoursComplexityDynamicOccupancy();
    });
});
