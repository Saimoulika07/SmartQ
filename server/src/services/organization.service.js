import {
  Branch,
  Department,
  Organization,
  RefreshToken,
  Service,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { USER_ROLES } from '../utils/constants.js';
import { escapeRegex, generateTemporaryPassword } from '../utils/security.js';

const buildPagination = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

/* ---------- Organization Profile & Dashboard ---------- */

export const getOwnOrganizationDetails = async (organizationId) => {
  const organization = await Organization.findById(organizationId)
    .populate('adminUser', 'name email phone isActive lastLogin')
    .populate('approvedBy', 'name email')
    .populate('rejectedBy', 'name email')
    .populate('suspendedBy', 'name email')
    .lean();

  if (!organization) {
    throw ApiError.notFound('Organization not found', 'ORGANIZATION_NOT_FOUND');
  }

  return organization;
};

export const getOrganizationDashboardStats = async (organizationId) => {
  const [
    branchesTotal,
    branchesActive,
    departmentsTotal,
    departmentsActive,
    servicesTotal,
    servicesActive,
    staffTotal,
    staffActive,
  ] = await Promise.all([
    Branch.countDocuments({ organization: organizationId }),
    Branch.countDocuments({ organization: organizationId, isActive: true }),
    Department.countDocuments({ organization: organizationId }),
    Department.countDocuments({ organization: organizationId, isActive: true }),
    Service.countDocuments({ organization: organizationId }),
    Service.countDocuments({ organization: organizationId, isActive: true }),
    User.countDocuments({ organization: organizationId, role: USER_ROLES.STAFF }),
    User.countDocuments({ organization: organizationId, role: USER_ROLES.STAFF, isActive: true }),
  ]);

  return {
    branches: { total: branchesTotal, active: branchesActive },
    departments: { total: departmentsTotal, active: departmentsActive },
    services: { total: servicesTotal, active: servicesActive },
    staff: { total: staffTotal, active: staffActive },
  };
};

/* ---------- Branch CRUD ---------- */

export const listBranches = async (organizationId, { page = 1, limit = 20, search = '', isActive }) => {
  const filter = { organization: organizationId };
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { branchCode: pattern }, { city: pattern }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Branch.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Branch.countDocuments(filter),
  ]);

  return { items, pagination: buildPagination(page, limit, total) };
};

export const createBranch = async (organizationId, payload) => {
  const existing = await Branch.findOne({
    organization: organizationId,
    branchCode: payload.branchCode,
  })
    .select('_id')
    .lean();

  if (existing) {
    throw ApiError.conflict(
      `Branch code '${payload.branchCode}' already exists in your organization`,
      'DUPLICATE_BRANCH_CODE'
    );
  }

  return Branch.create({
    ...payload,
    organization: organizationId,
  });
};

export const getBranchById = async (organizationId, branchId) => {
  const branch = await Branch.findOne({ _id: branchId, organization: organizationId }).lean();
  if (!branch) {
    throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');
  }
  const [departmentsCount, servicesCount, staffCount] = await Promise.all([
    Department.countDocuments({ organization: organizationId, branch: branch._id }),
    Service.countDocuments({ organization: organizationId, branch: branch._id }),
    User.countDocuments({
      organization: organizationId,
      role: USER_ROLES.STAFF,
      assignedBranches: branch._id,
    }),
  ]);
  return { branch, metrics: { departments: departmentsCount, services: servicesCount, staff: staffCount } };
};

export const updateBranch = async (organizationId, branchId, payload) => {
  const branch = await Branch.findOne({ _id: branchId, organization: organizationId });
  if (!branch) {
    throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');
  }

  if (payload.branchCode && payload.branchCode !== branch.branchCode) {
    const duplicate = await Branch.findOne({
      organization: organizationId,
      branchCode: payload.branchCode,
      _id: { $ne: branch._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw ApiError.conflict(
        `Branch code '${payload.branchCode}' already exists in your organization`,
        'DUPLICATE_BRANCH_CODE'
      );
    }
  }

  Object.assign(branch, payload);
  await branch.save();
  return branch;
};

export const setBranchStatus = async (organizationId, branchId, isActive) => {
  const branch = await Branch.findOneAndUpdate(
    { _id: branchId, organization: organizationId },
    { $set: { isActive } },
    { returnDocument: 'after' }
  );
  if (!branch) {
    throw ApiError.notFound('Branch not found', 'BRANCH_NOT_FOUND');
  }
  return branch;
};

/* ---------- Department CRUD ---------- */

const assertBranchBelongsToOrg = async (organizationId, branchId) => {
  const branch = await Branch.findOne({ _id: branchId, organization: organizationId }).lean();
  if (!branch) {
    throw ApiError.badRequest(
      'Selected branch does not belong to your organization',
      [{ field: 'branch', message: 'Invalid branch reference for this organization' }],
      'INVALID_BRANCH_REFERENCE'
    );
  }
  return branch;
};

export const listDepartments = async (
  organizationId,
  { page = 1, limit = 20, branchId, search = '', isActive }
) => {
  const filter = { organization: organizationId };
  if (branchId) filter.branch = branchId;
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { departmentCode: pattern }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Department.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('branch', 'name branchCode city isActive')
      .lean(),
    Department.countDocuments(filter),
  ]);

  return { items, pagination: buildPagination(page, limit, total) };
};

export const createDepartment = async (organizationId, payload) => {
  await assertBranchBelongsToOrg(organizationId, payload.branch);

  const duplicate = await Department.findOne({
    organization: organizationId,
    branch: payload.branch,
    departmentCode: payload.departmentCode,
  })
    .select('_id')
    .lean();

  if (duplicate) {
    throw ApiError.conflict(
      `Department code '${payload.departmentCode}' already exists in this branch`,
      'DUPLICATE_DEPARTMENT_CODE'
    );
  }

  const created = await Department.create({
    ...payload,
    organization: organizationId,
  });

  return Department.findById(created._id)
    .populate('branch', 'name branchCode city isActive')
    .lean();
};

export const getDepartmentById = async (organizationId, departmentId) => {
  const department = await Department.findOne({
    _id: departmentId,
    organization: organizationId,
  })
    .populate('branch', 'name branchCode city isActive')
    .lean();

  if (!department) {
    throw ApiError.notFound('Department not found', 'DEPARTMENT_NOT_FOUND');
  }

  const [servicesCount, staffCount] = await Promise.all([
    Service.countDocuments({ organization: organizationId, department: department._id }),
    User.countDocuments({
      organization: organizationId,
      role: USER_ROLES.STAFF,
      assignedDepartments: department._id,
    }),
  ]);

  return { department, metrics: { services: servicesCount, staff: staffCount } };
};

export const updateDepartment = async (organizationId, departmentId, payload) => {
  const department = await Department.findOne({
    _id: departmentId,
    organization: organizationId,
  });
  if (!department) {
    throw ApiError.notFound('Department not found', 'DEPARTMENT_NOT_FOUND');
  }

  const targetBranch = payload.branch || department.branch.toString();
  const targetCode = payload.departmentCode || department.departmentCode;

  if (payload.branch && payload.branch !== department.branch.toString()) {
    await assertBranchBelongsToOrg(organizationId, payload.branch);
  }

  if (
    payload.branch !== undefined ||
    payload.departmentCode !== undefined
  ) {
    const duplicate = await Department.findOne({
      organization: organizationId,
      branch: targetBranch,
      departmentCode: targetCode,
      _id: { $ne: department._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw ApiError.conflict(
        `Department code '${targetCode}' already exists in this branch`,
        'DUPLICATE_DEPARTMENT_CODE'
      );
    }
  }

  Object.assign(department, payload);
  await department.save();

  return Department.findById(department._id)
    .populate('branch', 'name branchCode city isActive')
    .lean();
};

export const setDepartmentStatus = async (organizationId, departmentId, isActive) => {
  const department = await Department.findOneAndUpdate(
    { _id: departmentId, organization: organizationId },
    { $set: { isActive } },
    { returnDocument: 'after' }
  ).populate('branch', 'name branchCode city isActive');

  if (!department) {
    throw ApiError.notFound('Department not found', 'DEPARTMENT_NOT_FOUND');
  }
  return department;
};

/* ---------- Service CRUD ---------- */

const assertConsistentServiceHierarchy = async (organizationId, branchId, departmentId) => {
  await assertBranchBelongsToOrg(organizationId, branchId);

  const department = await Department.findOne({
    _id: departmentId,
    organization: organizationId,
  }).lean();

  if (!department) {
    throw ApiError.badRequest(
      'Selected department does not belong to your organization',
      [{ field: 'department', message: 'Invalid department reference for this organization' }],
      'INVALID_DEPARTMENT_REFERENCE'
    );
  }

  if (department.branch.toString() !== branchId.toString()) {
    throw ApiError.badRequest(
      'Selected department does not belong to the selected branch',
      [{ field: 'department', message: 'Department and branch mismatch' }],
      'BRANCH_DEPARTMENT_MISMATCH'
    );
  }

  return department;
};

export const listServices = async (
  organizationId,
  { page = 1, limit = 20, branchId, departmentId, search = '', isActive }
) => {
  const filter = { organization: organizationId };
  if (branchId) filter.branch = branchId;
  if (departmentId) filter.department = departmentId;
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { serviceCode: pattern }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Service.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('branch', 'name branchCode isActive')
      .populate('department', 'name departmentCode isActive')
      .lean(),
    Service.countDocuments(filter),
  ]);

  return { items, pagination: buildPagination(page, limit, total) };
};

export const createService = async (organizationId, payload) => {
  await assertConsistentServiceHierarchy(organizationId, payload.branch, payload.department);

  const duplicate = await Service.findOne({
    organization: organizationId,
    department: payload.department,
    serviceCode: payload.serviceCode,
  })
    .select('_id')
    .lean();

  if (duplicate) {
    throw ApiError.conflict(
      `Service code '${payload.serviceCode}' already exists in this department`,
      'DUPLICATE_SERVICE_CODE'
    );
  }

  const created = await Service.create({
    ...payload,
    organization: organizationId,
  });

  return Service.findById(created._id)
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();
};

export const getServiceById = async (organizationId, serviceId) => {
  const service = await Service.findOne({
    _id: serviceId,
    organization: organizationId,
  })
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();

  if (!service) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }

  return service;
};

export const updateService = async (organizationId, serviceId, payload) => {
  const service = await Service.findOne({
    _id: serviceId,
    organization: organizationId,
  });
  if (!service) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }

  const targetBranch = payload.branch || service.branch.toString();
  const targetDepartment = payload.department || service.department.toString();
  const targetCode = payload.serviceCode || service.serviceCode;

  if (payload.branch !== undefined || payload.department !== undefined) {
    await assertConsistentServiceHierarchy(organizationId, targetBranch, targetDepartment);
  }

  if (payload.department !== undefined || payload.serviceCode !== undefined) {
    const duplicate = await Service.findOne({
      organization: organizationId,
      department: targetDepartment,
      serviceCode: targetCode,
      _id: { $ne: service._id },
    })
      .select('_id')
      .lean();
    if (duplicate) {
      throw ApiError.conflict(
        `Service code '${targetCode}' already exists in this department`,
        'DUPLICATE_SERVICE_CODE'
      );
    }
  }

  Object.assign(service, payload);
  await service.save();

  return Service.findById(service._id)
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive')
    .lean();
};

export const setServiceStatus = async (organizationId, serviceId, isActive) => {
  const service = await Service.findOneAndUpdate(
    { _id: serviceId, organization: organizationId },
    { $set: { isActive } },
    { returnDocument: 'after' }
  )
    .populate('branch', 'name branchCode isActive')
    .populate('department', 'name departmentCode isActive');

  if (!service) {
    throw ApiError.notFound('Service not found', 'SERVICE_NOT_FOUND');
  }
  return service;
};

/* ---------- Staff Management ---------- */

const validateStaffAssignments = async (organizationId, branchIds = [], departmentIds = []) => {
  const branches = await Branch.find({
    _id: { $in: branchIds },
    organization: organizationId,
  })
    .select('_id')
    .lean();

  if (branches.length !== branchIds.length) {
    throw ApiError.badRequest(
      'One or more assigned branches do not belong to your organization',
      [{ field: 'assignedBranches', message: 'Invalid branch assignment for this organization' }],
      'INVALID_BRANCH_ASSIGNMENT'
    );
  }

  if (departmentIds.length > 0) {
    const branchIdSet = new Set(branchIds.map((id) => id.toString()));
    const departments = await Department.find({
      _id: { $in: departmentIds },
      organization: organizationId,
    })
      .select('_id branch')
      .lean();

    if (departments.length !== departmentIds.length) {
      throw ApiError.badRequest(
        'One or more assigned departments do not belong to your organization',
        [
          {
            field: 'assignedDepartments',
            message: 'Invalid department assignment for this organization',
          },
        ],
        'INVALID_DEPARTMENT_ASSIGNMENT'
      );
    }

    const mismatched = departments.some((dept) => !branchIdSet.has(dept.branch.toString()));
    if (mismatched) {
      throw ApiError.badRequest(
        'Assigned departments must belong to one of the staff member’s assigned branches',
        [
          {
            field: 'assignedDepartments',
            message: 'Department does not belong to any assigned branch',
          },
        ],
        'BRANCH_DEPARTMENT_MISMATCH'
      );
    }
  }
};

export const listStaff = async (
  organizationId,
  { page = 1, limit = 20, branchId, departmentId, search = '', isActive }
) => {
  const filter = { organization: organizationId, role: USER_ROLES.STAFF };
  if (branchId) filter.assignedBranches = branchId;
  if (departmentId) filter.assignedDepartments = departmentId;
  if (typeof isActive === 'boolean') filter.isActive = isActive;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('assignedBranches', 'name branchCode isActive')
      .populate('assignedDepartments', 'name departmentCode branch isActive')
      .lean(),
    User.countDocuments(filter),
  ]);

  const sanitized = items.map(({ password, __v, ...rest }) => rest);
  return { items: sanitized, pagination: buildPagination(page, limit, total) };
};

export const createStaff = async (organizationId, creatorUserId, payload) => {
  await validateStaffAssignments(
    organizationId,
    payload.assignedBranches,
    payload.assignedDepartments
  );

  const existing = await User.findOne({ email: payload.email }).select('_id').lean();
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_ALREADY_EXISTS');
  }

  // Generate a cryptographically secure temporary password — returned once and never logged/stored in plaintext.
  const temporaryPassword = generateTemporaryPassword(14);

  const staff = await User.create({
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    password: temporaryPassword,
    role: USER_ROLES.STAFF,
    organization: organizationId,
    assignedBranches: payload.assignedBranches,
    assignedDepartments: payload.assignedDepartments,
    mustChangePassword: true,
    createdBy: creatorUserId,
    isActive: true,
    isEmailVerified: false,
  });

  const hydrated = await User.findById(staff._id)
    .populate('assignedBranches', 'name branchCode isActive')
    .populate('assignedDepartments', 'name departmentCode branch isActive')
    .lean();

  const { password, __v, ...sanitizedStaff } = hydrated;

  return {
    staff: sanitizedStaff,
    temporaryPassword,
  };
};

export const getStaffById = async (organizationId, staffId) => {
  const staff = await User.findOne({
    _id: staffId,
    organization: organizationId,
    role: USER_ROLES.STAFF,
  })
    .populate('assignedBranches', 'name branchCode city isActive')
    .populate('assignedDepartments', 'name departmentCode branch isActive')
    .populate('createdBy', 'name email')
    .lean();

  if (!staff) {
    throw ApiError.notFound('Staff member not found', 'STAFF_NOT_FOUND');
  }

  const { password, __v, ...sanitized } = staff;
  return sanitized;
};

export const updateStaff = async (organizationId, staffId, payload) => {
  const staff = await User.findOne({
    _id: staffId,
    organization: organizationId,
    role: USER_ROLES.STAFF,
  });

  if (!staff) {
    throw ApiError.notFound('Staff member not found', 'STAFF_NOT_FOUND');
  }

  const targetBranches =
    payload.assignedBranches !== undefined
      ? payload.assignedBranches
      : staff.assignedBranches.map((id) => id.toString());

  const targetDepartments =
    payload.assignedDepartments !== undefined
      ? payload.assignedDepartments
      : staff.assignedDepartments.map((id) => id.toString());

  if (payload.assignedBranches !== undefined || payload.assignedDepartments !== undefined) {
    await validateStaffAssignments(organizationId, targetBranches, targetDepartments);
  }

  if (payload.name !== undefined) staff.name = payload.name;
  if (payload.phone !== undefined) staff.phone = payload.phone;
  if (payload.assignedBranches !== undefined) staff.assignedBranches = payload.assignedBranches;
  if (payload.assignedDepartments !== undefined) {
    staff.assignedDepartments = payload.assignedDepartments;
  }

  await staff.save();
  return getStaffById(organizationId, staff._id);
};

export const setStaffStatus = async (organizationId, staffId, isActive) => {
  const staff = await User.findOne({
    _id: staffId,
    organization: organizationId,
    role: USER_ROLES.STAFF,
  });

  if (!staff) {
    throw ApiError.notFound('Staff member not found', 'STAFF_NOT_FOUND');
  }

  staff.isActive = isActive;
  await staff.save();

  // Immediately revoke active refresh tokens when deactivating a staff member.
  if (!isActive) {
    await RefreshToken.updateMany(
      { user: staff._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'staff_deactivated' } }
    );
  }

  return getStaffById(organizationId, staff._id);
};
