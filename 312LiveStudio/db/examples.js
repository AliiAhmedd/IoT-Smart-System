/**
 * Database Usage Examples
 */

import { initializeDatabase } from './db';
import { MapDAO, WardDAO, VisitorDAO, StaffDAO, WaitingListDAO } from './dao';


/**
 * Example 1: Admin Dashboard - Get Overview Statistics
 */
export async function getAdminDashboardData() {
  try {
    const [
      maps,
      wards,
      visitorStats,
      staffStats,
      waitingStats
    ] = await Promise.all([
      MapDAO.getAllMaps(),
      WardDAO.getAllWards(),
      VisitorDAO.getVisitorStatistics(),
      StaffDAO.getStaffStatistics(),
      WaitingListDAO.getWaitingListStatistics()
    ]);

    return {
      maps,
      totalWards: wards.length,
      visitors: visitorStats,
      staff: staffStats,
      waitingList: waitingStats
    };
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    throw error;
  }
}

/**
 * Example 2: Staff Page - Get Nurse's Assigned Patients
 */
export async function getNursePatients(nurseID) {
  try {
    const [
      nurse,
      assignedPatients,
      waitingQueue,
      workload
    ] = await Promise.all([
      StaffDAO.getStaffById(nurseID),
      StaffDAO.getAssignedVisitors(nurseID, 'nurse'),
      WaitingListDAO.getStaffQueue(nurseID, 'waiting'),
      StaffDAO.getStaffWorkload(nurseID)
    ]);

    return {
      nurse,
      patients: assignedPatients,
      queue: waitingQueue,
      workload
    };
  } catch (error) {
    console.error('Error fetching nurse data:', error);
    throw error;
  }
}

/**
 * Example 3: Admit New Patient
 */
export async function admitNewPatient(patientData, roomID, nurseID, doctorID) {
  try {
    // Check if room has capacity
    const hasCapacity = await WardDAO.hasCapacity(roomID, 1);
    if (!hasCapacity) {
      throw new Error('Selected room is at full capacity');
    }

    // Create visitor
    const visitor = await VisitorDAO.createVisitor({
      ...patientData,
      assignedNurseID: nurseID,
      assignedDoctorID: doctorID,
      isActive: 1
    });

    // Admit to room (automatically updates occupancy)
    const updatedVisitor = await VisitorDAO.admitToRoom(visitor.visitorID, roomID);

    console.log('Patient admitted successfully:', updatedVisitor);
    return updatedVisitor;
  } catch (error) {
    console.error('Error admitting patient:', error);
    throw error;
  }
}

/**
 * Example 4: Add Visitor to Waiting List
 */
export async function addToQueue(visitorID, staffID, urgency, reason) {
  try {
    // Check staff location
    const staffLocation = await WaitingListDAO.getStaffLocation(staffID);
    
    // Get current queue length
    const currentQueue = await WaitingListDAO.getStaffQueue(staffID, 'waiting');

    // Add to waiting list
    const entry = await WaitingListDAO.addToWaitingList({
      visitorID,
      requestedStaffID: staffID,
      urgency,
      reason
    });

    return {
      entry,
      staffLocation,
      queuePosition: currentQueue.length + 1
    };
  } catch (error) {
    console.error('Error adding to waiting list:', error);
    throw error;
  }
}

/**
 * Example 5: Process Next Patient in Queue
 */
export async function processNextPatient(staffID) {
  try {
    const nextPatient = await WaitingListDAO.getNextInQueue(staffID);
    
    if (!nextPatient) {
      return { message: 'No patients in queue' };
    }

    // Mark as in-progress
    await WaitingListDAO.startProcessing(nextPatient.waitingID);

    // Update staff availability
    await StaffDAO.updateAvailability(staffID, false);

    return {
      patient: nextPatient,
      message: 'Now seeing patient'
    };
  } catch (error) {
    console.error('Error processing next patient:', error);
    throw error;
  }
}

/**
 * Example 6: Complete Patient Visit
 */
export async function completePatientVisit(waitingID, staffID, notes) {
  try {
    // Complete waiting list entry
    await WaitingListDAO.completeEntry(waitingID);

    // Update staff availability
    await StaffDAO.updateAvailability(staffID, true);

    // Get next patient if any
    const nextPatient = await WaitingListDAO.getNextInQueue(staffID);

    return {
      message: 'Visit completed',
      nextPatient
    };
  } catch (error) {
    console.error('Error completing visit:', error);
    throw error;
  }
}

/**
 * Example 7: Get Map with Ward Locations
 */
export async function getHospitalMap(mapID) {
  try {
    const mapWithLayout = await MapDAO.getMapWithLayout(mapID);
    const mapStats = await MapDAO.getMapStatistics(mapID);

    return {
      ...mapWithLayout,
      statistics: mapStats
    };
  } catch (error) {
    console.error('Error fetching map:', error);
    throw error;
  }
}

/**
 * Example 8: Search for Available Staff
 */
export async function findAvailableDoctor() {
  try {
    const doctors = await StaffDAO.findAvailableStaff('doctor');
    
    // Sort by workload (fewest patients first)
    doctors.sort((a, b) => a.patientCount - b.patientCount);

    return doctors;
  } catch (error) {
    console.error('Error finding available doctor:', error);
    throw error;
  }
}

/**
 * Example 9: Transfer Patient to Different Room
 */
export async function transferPatient(visitorID, newRoomID) {
  try {
    // Check capacity
    const hasCapacity = await WardDAO.hasCapacity(newRoomID, 1);
    if (!hasCapacity) {
      throw new Error('Target room is at full capacity');
    }

    // Transfer patient (automatically updates occupancy in both rooms)
    const updatedVisitor = await VisitorDAO.transferToRoom(visitorID, newRoomID);

    return {
      message: 'Patient transferred successfully',
      visitor: updatedVisitor
    };
  } catch (error) {
    console.error('Error transferring patient:', error);
    throw error;
  }
}

/**
 * Example 10: Get Room Details with Occupants
 */
export async function getRoomDetails(roomID) {
  try {
    const [
      ward,
      visitors,
      staff,
      statistics
    ] = await Promise.all([
      WardDAO.getWardById(roomID),
      WardDAO.getVisitorsInWard(roomID),
      WardDAO.getStaffInWard(roomID),
      WardDAO.getWardStatistics(roomID)
    ]);

    return {
      ward,
      visitors,
      staff,
      statistics
    };
  } catch (error) {
    console.error('Error fetching room details:', error);
    throw error;
  }
}

/**
 * Example 11: Update Staff Location
 */
export async function updateStaffLocation(staffID, newRoomID) {
  try {
    const updatedStaff = await StaffDAO.updateLocation(staffID, newRoomID);
    
    return {
      message: 'Staff location updated',
      staff: updatedStaff
    };
  } catch (error) {
    console.error('Error updating staff location:', error);
    throw error;
  }
}

/**
 * Example 12: Get High Priority Patients
 */
export async function getUrgentPatients() {
  try {
    const urgentEntries = await WaitingListDAO.getHighPriorityEntries();
    
    return urgentEntries;
  } catch (error) {
    console.error('Error fetching urgent patients:', error);
    throw error;
  }
}

/**
 * Example 13: Discharge Patient
 */
export async function dischargePatient(visitorID) {
  try {
    const visitor = await VisitorDAO.getVisitorById(visitorID);
    
    if (!visitor) {
      throw new Error('Visitor not found');
    }

    // Discharge patient (automatically updates room occupancy)
    const discharged = await VisitorDAO.dischargeVisitor(visitorID);

    return {
      message: 'Patient discharged successfully',
      visitor: discharged
    };
  } catch (error) {
    console.error('Error discharging patient:', error);
    throw error;
  }
}

// Export all example functions
export default {
  initializeApp,
  getAdminDashboardData,
  getNursePatients,
  admitNewPatient,
  addToQueue,
  processNextPatient,
  completePatientVisit,
  getHospitalMap,
  findAvailableDoctor,
  transferPatient,
  getRoomDetails,
  updateStaffLocation,
  getUrgentPatients,
  dischargePatient
};
