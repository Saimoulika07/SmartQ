import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import superAdminRoutes from './superAdmin.routes.js';
import organizationRoutes from './organization.routes.js';
import queueRoutes from './queue.routes.js';
import appointmentRoutes from './appointment.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/super-admin', superAdminRoutes);
router.use('/organization', organizationRoutes);
router.use('/queues', queueRoutes);
router.use('/appointments', appointmentRoutes);

export default router;
