import mongoose from 'mongoose';
import Employee from '../models/employee.model.js';
import Gym from '../models/gym.model.js';
import EmployeeAttendance from '../models/employeeAttendance.model.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { escapeRegex } from '../utils/searchHelper.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const resolveGym = async (gymId) => {
  if (!gymId) {
    throw ApiError.badRequest('Gym ID is required.');
  }
  const isObjectId = mongoose.Types.ObjectId.isValid(gymId);
  const gym = await Gym.findOne(
    isObjectId ? { $or: [{ _id: gymId }, { partnerId: gymId }] } : { partnerId: gymId }
  ).lean();
  if (!gym) {
    throw ApiError.notFound('Gym not found.');
  }
  return gym;
};

const getIstTodayBounds = () => {
  const istNow = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const startOfIstDay = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) -
      5.5 * 60 * 60 * 1000
  );
  const endOfIstDay = new Date(startOfIstDay.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { startOfIstDay, endOfIstDay };
};

const formatDuration = (start, end) => {
  const ms = Math.max(0, new Date(end).getTime() - new Date(start).getTime());
  const totalMins = Math.floor(ms / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
};

/**
 * GET /api/v1/attendance/employees/search?gymId=...&query=...
 * Search active gym employees by Employee ID, Name, or Phone Number
 */
export const searchEmployeesForCheckIn = asyncHandler(async (req, res) => {
  const { gymId, query = '' } = req.query;
  const gym = await resolveGym(gymId);

  const gymFilter = {
    $or: [
      { gymId: gym._id },
      { gymId: String(gym._id) },
      ...(gym.partnerId ? [{ gymPartnerId: gym.partnerId }] : []),
    ],
  };

  const statusFilter = { status: { $nin: ['Inactive', 'Terminated', 'Deactivated'] } };
  const trimmed = String(query || '').trim();

  const filter = trimmed
    ? {
        $and: [
          gymFilter,
          statusFilter,
          {
            $or: [
              { employeeId: { $regex: escapeRegex(trimmed), $options: 'i' } },
              { name: { $regex: escapeRegex(trimmed), $options: 'i' } },
              { phone: { $regex: escapeRegex(trimmed), $options: 'i' } },
            ],
          },
        ],
      }
    : { $and: [gymFilter, statusFilter] };

  const employees = await Employee.find(filter)
    .select('_id employeeId name role phone avatar status schedule type')
    .sort({ name: 1 })
    .limit(40)
    .lean();

  const empIds = employees.map((e) => e._id);
  const activeLogs =
    empIds.length > 0
      ? await EmployeeAttendance.find({
          gymId: gym._id,
          employeeId: { $in: empIds },
          status: 'Checked-In',
        }).lean()
      : [];

  const activeByEmpId = new Map(activeLogs.map((l) => [String(l.employeeId), l]));

  const results = employees.map((emp) => {
    const active = activeByEmpId.get(String(emp._id));
    return {
      _id: emp._id,
      employeeId: emp.employeeId,
      name: emp.name,
      role: emp.role || 'Staff',
      phone: emp.phone || '',
      avatar: emp.avatar || null,
      type: emp.type || 'Full-Time',
      shift:
        emp.schedule?.workingTimeStart && emp.schedule?.workingTimeEnd
          ? `${emp.schedule.workingTimeStart} - ${emp.schedule.workingTimeEnd}`
          : '',
      isCheckedIn: Boolean(active),
      activeAttendanceId: active ? active._id : null,
      checkInTime: active ? active.checkInTime : null,
    };
  });

  return res.status(200).json(ApiResponse.success(results, 'Employees retrieved successfully.'));
});

/**
 * POST /api/v1/attendance/employees/check-in
 * Mark employee check-in (no OTP or QR required)
 */
export const checkInEmployee = asyncHandler(async (req, res) => {
  const { gymId, employeeId, notes = '' } = req.body;
  const gym = await resolveGym(gymId);

  if (!employeeId) {
    throw ApiError.badRequest('Employee ID is required.');
  }

  const isObjId = mongoose.Types.ObjectId.isValid(employeeId);
  const employee = await Employee.findOne({
    $and: [
      isObjId ? { $or: [{ _id: employeeId }, { employeeId }] } : { employeeId },
      {
        $or: [
          { gymId: gym._id },
          { gymId: String(gym._id) },
          ...(gym.partnerId ? [{ gymPartnerId: gym.partnerId }] : []),
        ],
      },
    ],
  }).lean();

  if (!employee) {
    throw ApiError.notFound('Employee not found for this gym.');
  }

  if (['Inactive', 'Terminated', 'Deactivated'].includes(employee.status)) {
    throw ApiError.badRequest('Inactive employees cannot be checked in.');
  }

  const existingActive = await EmployeeAttendance.findOne({
    employeeId: employee._id,
    gymId: gym._id,
    status: 'Checked-In',
  });

  if (existingActive) {
    throw ApiError.badRequest(`${employee.name} is already checked in.`);
  }

  const attendance = await EmployeeAttendance.create({
    employeeId: employee._id,
    gymId: gym._id,
    employeeCode: employee.employeeId || '',
    employeeName: employee.name || 'Staff Member',
    role: employee.role || 'Staff',
    phone: employee.phone || '',
    checkInTime: new Date(),
    status: 'Checked-In',
    verifiedBy: req.user?.fullName || req.user?.name || 'Gym Desk',
    notes: String(notes || '').trim(),
  });

  return res
    .status(201)
    .json(ApiResponse.created(attendance, `${employee.name} checked in successfully.`));
});

/**
 * POST /api/v1/attendance/employees/check-out
 * Mark employee check-out
 */
export const checkOutEmployee = asyncHandler(async (req, res) => {
  const { gymId, employeeId, attendanceId } = req.body;
  const gym = await resolveGym(gymId);

  let record = null;
  if (attendanceId && mongoose.Types.ObjectId.isValid(attendanceId)) {
    record = await EmployeeAttendance.findOne({
      _id: attendanceId,
      gymId: gym._id,
      status: 'Checked-In',
    });
  } else if (employeeId) {
    const isObjId = mongoose.Types.ObjectId.isValid(employeeId);
    record = await EmployeeAttendance.findOne({
      gymId: gym._id,
      status: 'Checked-In',
      ...(isObjId ? { employeeId } : { employeeCode: employeeId }),
    }).sort({ checkInTime: -1 });
  } else {
    throw ApiError.badRequest('Either attendanceId or employeeId is required.');
  }

  if (!record) {
    throw ApiError.notFound('No active check-in found for this employee.');
  }

  const now = new Date();
  record.checkOutTime = now;
  record.status = 'Completed';
  await record.save();

  const durationStr = formatDuration(record.checkInTime, now);

  return res.status(200).json(
    ApiResponse.success(
      { ...record.toObject(), durationStr },
      `${record.employeeName} checked out (${durationStr}).`
    )
  );
});

/**
 * GET /api/v1/attendance/employees/today?gymId=...
 * Get today's employee attendance logs for a gym
 */
export const getTodayEmployeeAttendance = asyncHandler(async (req, res) => {
  const { gymId } = req.query;
  const gym = await resolveGym(gymId);
  const { startOfIstDay, endOfIstDay } = getIstTodayBounds();

  const logs = await EmployeeAttendance.find({
    gymId: gym._id,
    checkInTime: { $gte: startOfIstDay, $lte: endOfIstDay },
  })
    .populate('employeeId', 'employeeId name role phone avatar')
    .sort({ checkInTime: -1 })
    .lean();

  const formatted = logs.map((log) => ({
    ...log,
    durationStr:
      log.status === 'Completed' && log.checkOutTime
        ? formatDuration(log.checkInTime, log.checkOutTime)
        : 'On Shift',
  }));

  const checkedInNow = formatted.filter((l) => l.status === 'Checked-In').length;
  const completedToday = formatted.filter((l) => l.status === 'Completed').length;

  return res.status(200).json(
    ApiResponse.success(
      {
        logs: formatted,
        summary: {
          totalToday: formatted.length,
          checkedInNow,
          completedToday,
        },
      },
      "Today's employee attendance retrieved successfully."
    )
  );
});

/**
 * GET /api/v1/attendance/employees/:employeeId/history?gymId=...
 * Get attendance history for a specific employee
 */
export const getEmployeeAttendanceHistory = asyncHandler(async (req, res) => {
  const { employeeId } = req.params;
  const { gymId } = req.query;

  if (!employeeId || !mongoose.Types.ObjectId.isValid(employeeId)) {
    throw ApiError.badRequest('Valid employeeId is required.');
  }

  const filter = { employeeId };
  if (gymId) {
    const gym = await resolveGym(gymId);
    filter.gymId = gym._id;
  }

  const logs = await EmployeeAttendance.find(filter)
    .sort({ checkInTime: -1 })
    .limit(50)
    .lean();

  const formatted = logs.map((log) => ({
    ...log,
    durationStr:
      log.status === 'Completed' && log.checkOutTime
        ? formatDuration(log.checkInTime, log.checkOutTime)
        : 'On Shift',
  }));

  return res
    .status(200)
    .json(ApiResponse.success(formatted, 'Employee attendance history retrieved successfully.'));
});
