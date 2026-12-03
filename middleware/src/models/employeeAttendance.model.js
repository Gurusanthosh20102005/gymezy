import mongoose from 'mongoose';

export const EMPLOYEE_ATTENDANCE_STATUS = ['Checked-In', 'Completed'];

const employeeAttendanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    gymId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gym',
      required: true,
      index: true,
    },
    employeeCode: {
      type: String,
      trim: true,
      default: '',
    },
    employeeName: {
      type: String,
      trim: true,
      default: 'Staff Member',
    },
    role: {
      type: String,
      trim: true,
      default: 'Staff',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    checkInTime: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    checkOutTime: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: EMPLOYEE_ATTENDANCE_STATUS,
      default: 'Checked-In',
      index: true,
    },
    verifiedBy: {
      type: String,
      default: 'Gym Desk',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

employeeAttendanceSchema.index({ employeeId: 1, gymId: 1, status: 1 });
employeeAttendanceSchema.index({ gymId: 1, checkInTime: -1 });

export const EmployeeAttendance =
  mongoose.models.EmployeeAttendance ||
  mongoose.model('EmployeeAttendance', employeeAttendanceSchema);

export default EmployeeAttendance;
