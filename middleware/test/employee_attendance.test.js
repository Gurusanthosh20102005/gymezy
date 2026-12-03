import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Gym from '../src/models/gym.model.js';
import Employee from '../src/models/employee.model.js';
import EmployeeAttendance, {
  EMPLOYEE_ATTENDANCE_STATUS,
} from '../src/models/employeeAttendance.model.js';
import {
  checkInEmployee,
  checkOutEmployee,
  getTodayEmployeeAttendance,
} from '../src/controllers/employeeAttendance.controller.js';

const invokeHandler = (handler, req) =>
  new Promise((resolve, reject) => {
    let statusCode;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode, body });
        return this;
      },
    };
    handler(req, res, reject);
  });

describe('EmployeeAttendance Model & Controller', () => {
  it('defines Checked-In and Completed statuses and required refs', () => {
    assert.deepEqual(EMPLOYEE_ATTENDANCE_STATUS, ['Checked-In', 'Completed']);
    assert.ok(EmployeeAttendance.schema.path('employeeId'));
    assert.ok(EmployeeAttendance.schema.path('gymId'));
    assert.ok(EmployeeAttendance.schema.path('checkInTime'));
  });

  it('checkInEmployee creates an active shift record and blocks duplicate check-in', async () => {
    const gymId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();

    const gymMock = mock.method(Gym, 'findOne', () => ({
      lean: async () => ({ _id: gymId, partnerId: 'GYM141', name: 'Tester_01' }),
    }));
    const empMock = mock.method(Employee, 'findOne', () => ({
      lean: async () => ({
        _id: empId,
        employeeId: 'TR014',
        name: 'Ramya',
        role: 'Trainer',
        phone: '+918745689969',
        status: 'Active',
      }),
    }));

    let activeExists = false;
    const findActiveMock = mock.method(EmployeeAttendance, 'findOne', async () =>
      activeExists ? { _id: new mongoose.Types.ObjectId(), status: 'Checked-In' } : null
    );
    const createMock = mock.method(EmployeeAttendance, 'create', async (doc) => ({
      _id: new mongoose.Types.ObjectId(),
      ...doc,
    }));

    const first = await invokeHandler(checkInEmployee, {
      body: { gymId: gymId.toString(), employeeId: empId.toString() },
      user: { fullName: 'Madhu' },
    });
    assert.equal(first.statusCode, 201);
    assert.equal(first.body.data.status, 'Checked-In');

    activeExists = true;
    await assert.rejects(
      () =>
        invokeHandler(checkInEmployee, {
          body: { gymId: gymId.toString(), employeeId: empId.toString() },
          user: { fullName: 'Madhu' },
        }),
      /already checked in/i
    );

    gymMock.mock.restore();
    empMock.mock.restore();
    findActiveMock.mock.restore();
    createMock.mock.restore();
  });

  it('checkOutEmployee marks active shift Completed and computes duration', async () => {
    const gymId = new mongoose.Types.ObjectId();
    const attId = new mongoose.Types.ObjectId();
    const checkInTime = new Date(Date.now() - 65 * 60 * 1000);

    const gymMock = mock.method(Gym, 'findOne', () => ({
      lean: async () => ({ _id: gymId, partnerId: 'GYM141' }),
    }));

    const fakeRecord = {
      _id: attId,
      gymId,
      employeeName: 'Ramya',
      checkInTime,
      checkOutTime: null,
      status: 'Checked-In',
      async save() {},
      toObject() {
        return {
          _id: this._id,
          employeeName: this.employeeName,
          checkInTime: this.checkInTime,
          checkOutTime: this.checkOutTime,
          status: this.status,
        };
      },
    };

    const findAttMock = mock.method(EmployeeAttendance, 'findOne', async () => fakeRecord);

    const out = await invokeHandler(checkOutEmployee, {
      body: { gymId: gymId.toString(), attendanceId: attId.toString() },
    });
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.data.status, 'Completed');
    assert.match(out.body.data.durationStr, /1h 5m|1h 4m/);

    gymMock.mock.restore();
    findAttMock.mock.restore();
  });

  it('getTodayEmployeeAttendance returns summary and logs', async () => {
    const gymId = new mongoose.Types.ObjectId();
    const gymMock = mock.method(Gym, 'findOne', () => ({
      lean: async () => ({ _id: gymId, partnerId: 'GYM141' }),
    }));
    const findMock = mock.method(EmployeeAttendance, 'find', () => ({
      populate: () => ({
        sort: () => ({
          lean: async () => [
            { _id: 'a1', employeeName: 'Ramya', status: 'Checked-In', checkInTime: new Date() },
          ],
        }),
      }),
    }));

    const res = await invokeHandler(getTodayEmployeeAttendance, {
      query: { gymId: gymId.toString() },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.summary.checkedInNow, 1);
    assert.equal(res.body.data.logs.length, 1);

    gymMock.mock.restore();
    findMock.mock.restore();
  });
});
