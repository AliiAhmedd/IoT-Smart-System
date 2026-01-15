# 🧪 Database Testing - Ready to Run!

## Quick Start

Your database testing interface is now ready! Here's how to test all 13 examples:

### 1. Start the App

```powershell
cd C:\Users\aliah\Downloads\312LiveStudio\312LiveStudio
npm start
```

Then press `w` for web or scan QR code with Expo Go app.

### 2. Navigate to DB Test Tab

Look for the **🧪 flask icon** in the bottom navigation tabs labeled "DB Test"

### 3. Run Tests Interactively

The page will show:
- ✅ **Database Ready** status at the top
- **13 test cards**, each with:
  - Test number and name
  - Description of what it does
  - "Run Test" button
  - Results section (appears after running)

### 4. See Data Changes in Real-Time

**To see results:**
1. Tap "Run Test" on any test
2. Wait for success message
3. Tap the **timestamp** to expand results
4. View JSON data showing database changes

**Recommended test order:**
```
Test 1  → See initial dashboard stats
Test 3  → Admit new patient (adds data)
Test 2  → View nurse's patients
Test 4  → Add to waiting queue
Test 5  → Process next patient
Test 10 → See room details with occupants
Test 9  → Transfer patient (watch occupancy change)
Test 11 → Move staff to different room
Test 12 → Check urgent patients
Test 13 → Discharge patient (watch data update)
```

## What You'll See

### Example: Test 3 (Admit New Patient)

**Before running:** Room 2 has 4/6 occupancy

**After running:**
```json
{
  "visitorID": 4,
  "firstName": "Test",
  "lastName": "Patient",
  "phoneNumber": "555-9999",
  "currentRoomID": 2,
  "assignedNurseID": 1,
  "assignedDoctorID": 4,
  "isActive": 1,
  "currentRoomName": "ICU Ward A"
}
```

**Database changes:**
- New visitor record created
- Room 2 occupancy: 4 → 5
- Assigned to nurse 1 and doctor 4

### Example: Test 9 (Transfer Patient)

**Before:** Visitor 1 in Room 2

**After:**
```json
{
  "message": "Patient transferred successfully",
  "visitor": {
    "visitorID": 1,
    "currentRoomID": 3,
    "currentRoomName": "General Ward 101"
  }
}
```

**Database changes:**
- Room 2 occupancy decreased
- Room 3 occupancy increased
- Visitor's currentRoomID updated

### Example: Test 4 (Add to Waiting Queue)

**Result:**
```json
{
  "entry": {
    "waitingID": 4,
    "visitorID": 1,
    "requestedStaffID": 5,
    "urgency": 2,
    "status": "waiting",
    "estimatedWaitTime": 15
  },
  "staffLocation": {
    "staffID": 5,
    "firstName": "Dr. Emily",
    "lastName": "Davis",
    "currentRoomID": 1,
    "roomName": "Emergency Room 1"
  },
  "queuePosition": 2
}
```

**Shows:**
- New waiting list entry created
- Current location of requested staff
- Position in queue

## Features

### ✨ Real-Time Updates
Each test shows exactly what data was created or modified

### 📊 Visual Feedback
- Loading indicators during operations
- Success/error alerts
- Expandable JSON results

### 🔍 Track Changes
Run Test 1 (Dashboard) between tests to see overall statistics change:
```json
{
  "visitors": {
    "totalVisitors": 3 → 4,  // After Test 3
    "activeVisitors": 3 → 4
  },
  "waitingList": {
    "waitingCount": 3 → 4    // After Test 4
  }
}
```

## Test Details

| Test | Action | Data Modified |
|------|--------|---------------|
| 1 | Get Dashboard | None (read-only) |
| 2 | Get Nurse Patients | None (read-only) |
| 3 | Admit Patient | `visitors`, `wards.currentOccupancy` |
| 4 | Add to Queue | `waiting_list` |
| 5 | Process Patient | `waiting_list.status`, `staff.isAvailable` |
| 6 | Complete Visit | `waiting_list.status`, `staff.isAvailable` |
| 7 | Get Map | None (read-only) |
| 8 | Find Doctor | None (read-only) |
| 9 | Transfer Patient | `visitors.currentRoomID`, `wards.currentOccupancy` ×2 |
| 10 | Get Room Details | None (read-only) |
| 11 | Update Location | `staff.currentRoomID` |
| 12 | Get Urgent | None (read-only) |
| 13 | Discharge | `visitors.isActive`, `wards.currentOccupancy` |

## Sample Data Available

Your database starts with:
- **3 patients** (John Doe, Alice Johnson, Bob Williams)
- **6 staff members** (3 nurses, 2 doctors, 1 admin)
- **4 rooms** (Emergency, ICU, General, Operating)
- **3 waiting list entries**

## Tips

### 💡 Best Practices
- Run tests in order first time
- Check dashboard (Test 1) between tests
- Expand results to see full data
- Watch for occupancy changes

### 🐛 Troubleshooting
- **Database Not Ready**: Restart app
- **Test fails**: Check if dependent data exists
- **No results**: Tap timestamp to expand

### 📱 Platform Notes
- Works on web, iOS, and Android
- Data persists between app restarts
- SQLite database stored locally

## Next Steps

After testing:

1. **Understand the data structure** by reviewing results
2. **Check implementation** in [db/examples.js](./examples.js)
3. **Integrate into your pages** using [db/QUICKSTART.js](./QUICKSTART.js)
4. **Read DAO documentation** in [db/README.md](./README.md)
5. **Build your features** using the same patterns

## Files Created

```
db/
├── schema.sql          # Database schema
├── db.js              # Database connection
├── examples.js        # 13 example functions
├── test-runner.js     # CLI test script
├── README.md          # Full documentation
├── QUICKSTART.js      # Integration guide
├── TESTING.md         # Testing instructions
└── dao/
    ├── MapDAO.js      # Map operations
    ├── WardDAO.js     # Room operations
    ├── VisitorDAO.js  # Patient operations
    ├── StaffDAO.js    # Staff operations
    ├── WaitingListDAO.js # Queue operations
    └── index.js       # DAO exports

app/(tabs)/
└── dbtest.tsx         # Interactive test page
```

---

## 🚀 Ready to Test!

Open your app, go to the **DB Test** tab, and start testing! Watch your hospital database come to life with real data operations.
