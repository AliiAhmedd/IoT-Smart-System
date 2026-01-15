# Database Testing Instructions

## Interactive Testing (Recommended)

### Option 1: Using the React Native App

1. **Start the app** (if not already running):
   ```powershell
   cd C:\Users\aliah\Downloads\312LiveStudio\312LiveStudio
   npm start
   ```

2. **Navigate to the DB Test tab** in your app (the flask icon)

3. **Run tests interactively**:
   - Wait for "Database Ready" message
   - Tap any "Run Test" button to execute that example
   - View results by tapping the timestamp
   - Results show in JSON format with expandable sections

4. **Test Order** (recommended sequence):
   - Test 1: Get Admin Dashboard (see initial state)
   - Test 3: Admit New Patient (adds data)
   - Test 2: Get Nurse Patients (see assigned patients)
   - Test 4: Add to Waiting Queue (creates queue entry)
   - Test 5: Process Next Patient (updates queue)
   - Test 6: Complete Patient Visit (finishes queue entry)
   - Test 7: Get Hospital Map (see layout)
   - Test 8: Find Available Doctor (search doctors)
   - Test 10: Get Room Details (room info with occupants)
   - Test 9: Transfer Patient (moves patient between rooms)
   - Test 11: Update Staff Location (move staff)
   - Test 12: Get Urgent Patients (high priority queue)
   - Test 13: Discharge Patient (remove from system)

### What Each Test Does:

**Test 1: Get Admin Dashboard**
- Fetches overall statistics
- Shows: total maps, wards, visitors, staff, waiting list

**Test 2: Get Nurse Patients**
- Gets assigned patients for nurse ID 1
- Shows: patients, waiting queue, workload

**Test 3: Admit New Patient**
- Creates new patient "Test Patient"
- Assigns to room 2, nurse 1, doctor 4
- Updates room occupancy automatically

**Test 4: Add to Waiting Queue**
- Adds visitor 1 to queue for staff member 5
- Priority level: 2 (medium)
- Shows: entry details, staff location, queue position

**Test 5: Process Next Patient**
- Pulls next patient from staff 5's queue
- Marks entry as "in-progress"
- Sets staff as unavailable

**Test 6: Complete Patient Visit**
- Completes waiting list entry
- Marks staff as available again
- Returns next patient if any

**Test 7: Get Hospital Map**
- Gets map with 10x10 grid layout
- Shows: all wards on map, statistics

**Test 8: Find Available Doctor**
- Searches for cardiologists
- Sorts by workload (fewest patients first)

**Test 9: Transfer Patient**
- Moves visitor 1 to room 3
- Updates occupancy in both rooms automatically

**Test 10: Get Room Details**
- Gets room 2 information
- Shows: ward details, current visitors, staff, statistics

**Test 11: Update Staff Location**
- Moves staff member 1 to room 4
- Updates current location tracking

**Test 12: Get Urgent Patients**
- Gets high priority (1-2) waiting list entries
- Sorted by urgency and time

**Test 13: Discharge Patient**
- Discharges visitor 2
- Sets as inactive, records discharge date
- Reduces room occupancy

## Viewing Database Changes

### In the App:
- After running each test, tap the timestamp to expand results
- You'll see the JSON data showing what was added/modified
- Run Test 1 (Dashboard) periodically to see overall changes

### Key Things to Watch:

1. **Room Occupancy Changes**:
   - Test 3 (Admit) increases currentOccupancy
   - Test 9 (Transfer) updates both rooms
   - Test 13 (Discharge) decreases occupancy

2. **Waiting List Flow**:
   - Test 4: status = "waiting"
   - Test 5: status = "in-progress"
   - Test 6: status = "completed", completedAt set

3. **Staff Availability**:
   - Test 5: isAvailable = 0 (busy)
   - Test 6: isAvailable = 1 (available again)

4. **Patient Data**:
   - Test 3: Creates new visitor record
   - Test 9: currentRoomID changes
   - Test 13: isActive = 0, dischargeDate set

## Troubleshooting

### "Database Not Ready"
- Check console for initialization errors
- Ensure expo-sqlite is installed
- Restart the app

### Test Fails
- Some tests depend on previous data
- Run Test 1 first to check database state
- Check if sample data exists (nurses, doctors, rooms)

### Can't See Results
- Tap the timestamp row to expand
- Results may be large - scroll inside the result box

## Sample Data Available

The database includes sample data:
- **1 Map**: "Main Hospital Floor" (10x10)
- **4 Wards**: Emergency, ICU, General, Operating
- **6 Staff**: 3 nurses, 2 doctors, 1 admin
- **3 Visitors**: Initial patients
- **3 Waiting List Entries**: Sample queue

## Next Steps

After testing:
1. Review the results to understand data structure
2. Check [db/examples.js](./examples.js) for function implementations
3. Use similar patterns in your own pages
4. Refer to [db/README.md](./README.md) for DAO documentation
5. See [db/QUICKSTART.js](./QUICKSTART.js) for integration guide
