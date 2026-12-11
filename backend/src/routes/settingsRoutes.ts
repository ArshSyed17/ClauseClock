import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settingsController';
import { requireDatabase } from '../middleware/requireDb';
import { validateBody } from '../middleware/validate';
import { updateSettingsSchema } from '../validators/settingsSchema';

const router = Router();

router.get('/', requireDatabase, getSettings);
router.put('/', validateBody(updateSettingsSchema), requireDatabase, updateSettings);

export default router;
