import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { USER_ROLES } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { getNormalizedStaffScope } from '../utils/scope.js';

let io = null;

export const getIO = () => io;

export const buildAllowedOrigins = () => {
  const origins = new Set();
  if (env.clientUrl) origins.add(env.clientUrl.replace(/\/+$/, ''));
  if (env.nodeEnv !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }
  return [...origins];
};

const leaveDynamicRooms = (socket) => {
  for (const room of socket.rooms) {
    if (room !== socket.id) {
      socket.leave(room);
    }
  }
};

export const joinAuthorizedRooms = (socket, user) => {
  leaveDynamicRooms(socket);

  const userRoom = `user:${String(user._id)}`;
  socket.join(userRoom);

  const orgId = user.organization?._id || user.organization;

  if (user.role === USER_ROLES.CUSTOMER) {
    socket.join('public:capacity');
    return;
  }

  if (user.role === USER_ROLES.SUPER_ADMIN) {
    socket.join('platform:super_admin');
    return;
  }

  if (!orgId) {
    return;
  }

  const orgIdStr = String(orgId);

  if (user.role === USER_ROLES.ORGANIZATION_ADMIN) {
    socket.join(`org:${orgIdStr}`);
    socket.join('public:capacity');
    return;
  }

  if (user.role === USER_ROLES.STAFF) {
    const { branchIds, deptIds } = getNormalizedStaffScope(user);
    // Fail closed: Staff must have both assigned branches and departments.
    if (branchIds.length === 0 || deptIds.length === 0) {
      return;
    }
    for (const bId of branchIds) {
      for (const dId of deptIds) {
        socket.join(`scope:${orgIdStr}:${String(bId)}:${String(dId)}`);
      }
    }
    socket.join('public:capacity');
  }
};

export const initSocketServer = (httpServer) => {
  if (io) return io;

  const allowedOrigins = buildAllowedOrigins();

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS'), false);
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Authenticate strictly with the existing JWT access token and DB user record.
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (typeof socket.handshake.headers?.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '');

      if (!token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.sub)
        .select('name email role isActive mustChangePassword organization assignedBranches assignedDepartments')
        .populate('organization', 'status isActive')
        .lean();

      if (!user || !user.isActive) {
        return next(new Error('ACCOUNT_INACTIVE'));
      }

      if (user.mustChangePassword) {
        return next(new Error('PASSWORD_CHANGE_REQUIRED'));
      }

      socket.data.user = {
        _id: user._id,
        role: user.role,
        organization: user.organization?._id || user.organization || null,
        assignedBranches: user.assignedBranches || [],
        assignedDepartments: user.assignedDepartments || [],
      };

      return next();
    } catch {
      return next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    joinAuthorizedRooms(socket, user);
    logger.debug?.(`Socket connected: ${socket.id} (${user.role})`);

    socket.on('disconnect', () => {
      logger.debug?.(`Socket disconnected: ${socket.id}`);
    });
  });

  logger.info('Socket.IO real-time server initialized');
  return io;
};

/**
 * Re-synchronizes room memberships when a user's role, active status, or assignments change.
 */
export const refreshUserRooms = async (userId) => {
  if (!io || !userId) return;
  try {
    const user = await User.findById(userId)
      .select('role isActive mustChangePassword organization assignedBranches assignedDepartments')
      .lean();

    const sockets = await io.in(`user:${String(userId)}`).fetchSockets();
    if (!user || !user.isActive || user.mustChangePassword) {
      for (const s of sockets) {
        s.disconnect(true);
      }
      return;
    }

    for (const s of sockets) {
      s.data.user = {
        _id: user._id,
        role: user.role,
        organization: user.organization || null,
        assignedBranches: user.assignedBranches || [],
        assignedDepartments: user.assignedDepartments || [],
      };
      joinAuthorizedRooms(s, s.data.user);
    }
  } catch (err) {
    logger.warn('Failed to refresh socket rooms', { message: err.message });
  }
};

export const closeSocketServer = async () => {
  if (!io) return;
  const instance = io;
  io = null;
  await new Promise((resolve) => instance.close(() => resolve()));
};
