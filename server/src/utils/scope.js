import { USER_ROLES } from './constants.js';

export const getNormalizedStaffScope = (user) => {
  const branchIds = Array.isArray(user?.assignedBranches)
    ? user.assignedBranches.map((id) => id?._id || id).filter(Boolean)
    : [];
  const deptIds = Array.isArray(user?.assignedDepartments)
    ? user.assignedDepartments.map((id) => id?._id || id).filter(Boolean)
    : [];

  return { branchIds, deptIds };
};

export const buildScopeFilter = (user, organizationId) => {
  if (user.role === USER_ROLES.STAFF) {
    const { branchIds, deptIds } = getNormalizedStaffScope(user);

    // Fail closed: staff MUST have both assigned branch(es) AND assigned department(s).
    if (branchIds.length === 0 || deptIds.length === 0) {
      return {
        organization: organizationId,
        branch: { $in: [] },
        department: { $in: [] },
      };
    }

    return {
      organization: organizationId,
      branch: { $in: branchIds },
      department: { $in: deptIds },
    };
  }

  return { organization: organizationId };
};

export const isEntityWithinStaffScope = (user, branchId, departmentId) => {
  if (user.role !== USER_ROLES.STAFF) return true;

  const { branchIds, deptIds } = getNormalizedStaffScope(user);
  // Fail closed when either branch or department assignments are missing or empty.
  if (branchIds.length === 0 || deptIds.length === 0) return false;

  const branchSet = new Set(branchIds.map((id) => String(id)));
  const deptSet = new Set(deptIds.map((id) => String(id)));

  return branchSet.has(String(branchId)) && deptSet.has(String(departmentId));
};
