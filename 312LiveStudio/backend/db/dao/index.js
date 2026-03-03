// Exports all daos so that othe files can use and import them 
const MapDAO = require('./MapDAO');
const WardDAO = require('./WardDAO');
const StaffDAO = require('./StaffDAO');
const VisitorDAO = require('./VisitorDAO');
const AppointmentDAO = require('./AppointmentDAO');
const WaitingListDAO = require('./WaitingListDAO');
const LocationDAO = require('./LocationDAO');
const AnalyticsDAO = require('./AnalyticsDAO');
const SettingsDAO = require('./SettingsDAO');
const WorkingHoursDAO = require('./WorkingHoursDAO');
const BranchDAO = require('./BranchDAO');
const PicoSensorDAO = require('./PicoSensorDAO');
const AnimalTypeDAO = require('./AnimalTypeDAO');
const AlertLogDAO = require('./AlertLogDAO');
const TelegramSettingsDAO = require('./TelegramSettingsDAO');

module.exports = {
  MapDAO,
  WardDAO,
  StaffDAO,
  VisitorDAO,
  AppointmentDAO,
  WaitingListDAO,
  LocationDAO,
  AnalyticsDAO,
  SettingsDAO,
  WorkingHoursDAO,
  BranchDAO,
  PicoSensorDAO,
  AnimalTypeDAO,
  AlertLogDAO,
  TelegramSettingsDAO
};
