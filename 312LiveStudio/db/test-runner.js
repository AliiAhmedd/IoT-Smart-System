/**
 * Command-Line Database Test Runner
 * Run this script to test all 13 database examples
 * 
 * Usage: node db/test-runner.js
 */

const { initializeDatabase } = require('./db.js');
const Examples = require('./examples.js');

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, colors.bright + colors.cyan);
  console.log('='.repeat(60));
}

function logSuccess(message) {
  log(`✅ ${message}`, colors.green);
}

function logError(message) {
  log(`❌ ${message}`, colors.red);
}

function logInfo(message) {
  log(`ℹ️  ${message}`, colors.blue);
}

function logData(data) {
  console.log(JSON.stringify(data, null, 2));
}

async function runTest(testNumber, testName, testFunction) {
  logSection(`Test ${testNumber}: ${testName}`);
  try {
    const result = await testFunction();
    logSuccess(`${testName} completed successfully`);
    logInfo('Result:');
    logData(result);
    return { success: true, result };
  } catch (error) {
    logError(`${testName} failed: ${error.message}`);
    console.error(error);
    return { success: false, error: error.message };
  }
}

async function runAllTests() {
  log('\n🧪 Starting Database Test Suite', colors.bright + colors.yellow);
  log('Testing all 13 examples...\n');

  const testResults = [];

  // Initialize database
  logSection('Initializing Database');
  try {
    await initializeDatabase();
    logSuccess('Database initialized successfully');
  } catch (error) {
    logError('Failed to initialize database: ' + error.message);
    process.exit(1);
  }

  // Test 1: Get Admin Dashboard
  testResults.push(await runTest(
    1,
    'Get Admin Dashboard',
    Examples.getAdminDashboardData
  ));

  await sleep(500);

  // Test 2: Get Nurse Patients
  testResults.push(await runTest(
    2,
    'Get Nurse Patients (Nurse ID: 1)',
    () => Examples.getNursePatients(1)
  ));

  await sleep(500);

  // Test 3: Admit New Patient
  testResults.push(await runTest(
    3,
    'Admit New Patient',
    () => Examples.admitNewPatient(
      {
        firstName: 'Test',
        lastName: 'Patient',
        phoneNumber: '555-9999',
        dateOfBirth: '1995-06-20',
        medicalCondition: 'Testing admission process',
        bloodType: 'O+',
        allergies: 'None'
      },
      2, // roomID
      1, // nurseID
      4  // doctorID
    )
  ));

  await sleep(500);

  // Test 4: Add to Waiting Queue
  testResults.push(await runTest(
    4,
    'Add to Waiting Queue',
    () => Examples.addToQueue(1, 5, 2, 'Test consultation request')
  ));

  await sleep(500);

  // Test 5: Process Next Patient
  testResults.push(await runTest(
    5,
    'Process Next Patient (Staff ID: 5)',
    () => Examples.processNextPatient(5)
  ));

  await sleep(500);

  // Test 6: Complete Patient Visit
  testResults.push(await runTest(
    6,
    'Complete Patient Visit',
    () => Examples.completePatientVisit(1, 5, 'Visit completed - prescribed medication')
  ));

  await sleep(500);

  // Test 7: Get Hospital Map
  testResults.push(await runTest(
    7,
    'Get Hospital Map (Map ID: 1)',
    () => Examples.getHospitalMap(1)
  ));

  await sleep(500);

  // Test 8: Find Available Doctor
  testResults.push(await runTest(
    8,
    'Find Available Doctor (Cardiology)',
    () => Examples.findAvailableDoctor('Cardiology')
  ));

  await sleep(500);

  // Test 9: Transfer Patient
  testResults.push(await runTest(
    9,
    'Transfer Patient (Visitor 1 to Room 3)',
    () => Examples.transferPatient(1, 3)
  ));

  await sleep(500);

  // Test 10: Get Room Details
  testResults.push(await runTest(
    10,
    'Get Room Details (Room ID: 2)',
    () => Examples.getRoomDetails(2)
  ));

  await sleep(500);

  // Test 11: Update Staff Location
  testResults.push(await runTest(
    11,
    'Update Staff Location (Staff 1 to Room 4)',
    () => Examples.updateStaffLocation(1, 4)
  ));

  await sleep(500);

  // Test 12: Get Urgent Patients
  testResults.push(await runTest(
    12,
    'Get Urgent Patients',
    Examples.getUrgentPatients
  ));

  await sleep(500);

  // Test 13: Discharge Patient
  testResults.push(await runTest(
    13,
    'Discharge Patient (Visitor ID: 2)',
    () => Examples.dischargePatient(2)
  ));

  // Summary
  logSection('Test Summary');
  const passed = testResults.filter(r => r.success).length;
  const failed = testResults.filter(r => !r.success).length;
  
  log(`\nTotal Tests: ${testResults.length}`, colors.bright);
  logSuccess(`Passed: ${passed}`);
  if (failed > 0) {
    logError(`Failed: ${failed}`);
  }
  
  const successRate = ((passed / testResults.length) * 100).toFixed(1);
  log(`\nSuccess Rate: ${successRate}%`, colors.bright + colors.cyan);
  
  if (failed === 0) {
    log('\n🎉 All tests passed!', colors.bright + colors.green);
  } else {
    log('\n⚠️  Some tests failed. Check the output above for details.', colors.yellow);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Run all tests
runAllTests()
  .then(() => {
    log('\n✨ Test suite completed\n', colors.bright);
    process.exit(0);
  })
  .catch((error) => {
    logError('Test suite failed with error: ' + error.message);
    console.error(error);
    process.exit(1);
  });
