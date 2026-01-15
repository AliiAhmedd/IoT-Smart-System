/**
 * DAO Index File
 * Exports all Data Access Objects for easy importing
 */

export { MapDAO } from './MapDAO';
export { WardDAO } from './WardDAO';
export { VisitorDAO } from './VisitorDAO';
export { WaitingListDAO } from './WaitingListDAO';
export { StaffDAO } from './StaffDAO';
export { LocationDAO } from './LocationDAO';

// Default export as a namespace object
export default {
  MapDAO: require('./MapDAO').MapDAO,
  WardDAO: require('./WardDAO').WardDAO,
  VisitorDAO: require('./VisitorDAO').VisitorDAO,
  WaitingListDAO: require('./WaitingListDAO').WaitingListDAO,
  StaffDAO: require('./StaffDAO').StaffDAO,
  LocationDAO: require('./LocationDAO').LocationDAO,
};
