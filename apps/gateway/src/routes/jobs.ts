import { Router } from 'express';
import { authenticateJWT } from '../middleware/auth';
// import { getJobStatus, cleanOldJobs } from '../controllers/jobController';
import { jobQueueService } from '../services/jobQueue';

const router = Router();

// Job status endpoint - temporarily disabled
// router.get('/:queueName/:jobId/status', authenticateJWT, getJobStatus);

// Clean old jobs endpoint (admin only) - temporarily disabled
// router.post('/clean', authenticateJWT, cleanOldJobs);

// Bull Board dashboard for job monitoring (admin only)
// In production, you should add additional authentication
router.use('/admin/queues', jobQueueService.getRouter());

export default router;