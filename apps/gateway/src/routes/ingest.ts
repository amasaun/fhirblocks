import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { ingestSmart, ingestUpload } from '../controllers/ingestController';

const router = Router();

router.use(authenticate as any);

router.post('/smart', ingestSmart as any);
router.post('/upload', ...ingestUpload as any);

export default router;