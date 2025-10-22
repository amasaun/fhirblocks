import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { getRecords, getRecordByCid } from '../controllers/recordsController';

const router = Router();

router.use(authenticate as any);

router.get('/', getRecords as any);
router.get('/:cid', getRecordByCid as any);

export default router;