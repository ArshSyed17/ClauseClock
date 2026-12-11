import { Router } from 'express';
import { listActivities } from '../controllers/activityController';
import { requireDatabase } from '../middleware/requireDb';

const router = Router();

router.get('/', requireDatabase, listActivities);

export default router;
