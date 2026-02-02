// Exports all daos so that othe files can use and import them 
const MapDAO = require('./MapDAO');
const WardDAO = require('./WardDAO');
const StaffDAO = require('./StaffDAO');
const VisitorDAO = require('./VisitorDAO');
<<<<<<< HEAD
const AppointmentDAO = require('./AppointmentDAO');
=======
>>>>>>> f6f00803249ec64f063d4ccc36f6c11920c60129
const WaitingListDAO = require('./WaitingListDAO');
const LocationDAO = require('./LocationDAO');
const AnalyticsDAO = require('./AnalyticsDAO');
const SettingsDAO = require('./SettingsDAO');
<<<<<<< HEAD
const WorkingHoursDAO = require('./WorkingHoursDAO');
=======
>>>>>>> f6f00803249ec64f063d4ccc36f6c11920c60129

module.exports = {
  MapDAO,
  WardDAO,
  StaffDAO,
  VisitorDAO,
<<<<<<< HEAD
  AppointmentDAO,
  WaitingListDAO,
  LocationDAO,
  AnalyticsDAO,
  SettingsDAO,
  WorkingHoursDAO,
=======
  WaitingListDAO,
  LocationDAO,
  AnalyticsDAO,
>>>>>>> f6f00803249ec64f063d4ccc36f6c11920c60129
  SettingsDAO
};
