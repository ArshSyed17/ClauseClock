import { Router } from 'express';
import {
  completeObligation,
  createObligation,
  deleteObligation,
  getObligationById,
  listObligations,
  updateObligation,
} from '../controllers/obligationController';
import { requireDatabase } from '../middleware/requireDb';
import { validateBody, validateObjectIdParam } from '../middleware/validate';
import { createObligationSchema, updateObligationSchema } from '../validators/obligationSchema';

const router = Router();

router.get('/', requireDatabase, listObligations);
router.get('/:id', validateObjectIdParam('id'), requireDatabase, getObligationById);
router.post('/', validateBody(createObligationSchema), requireDatabase, createObligation);
router.put('/:id', validateObjectIdParam('id'), validateBody(updateObligationSchema), requireDatabase, updateObligation);
router.patch('/:id/complete', validateObjectIdParam('id'), requireDatabase, completeObligation);
router.delete('/:id', validateObjectIdParam('id'), requireDatabase, deleteObligation);

export default router;
