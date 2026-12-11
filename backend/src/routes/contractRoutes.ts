import { Router } from 'express';
import {
  createContract,
  deleteContract,
  getContractById,
  listContracts,
  updateContract,
} from '../controllers/contractController';
import { requireDatabase } from '../middleware/requireDb';
import { validateBody, validateObjectIdParam } from '../middleware/validate';
import { createContractSchema, updateContractSchema } from '../validators/contractSchema';

const router = Router();

router.get('/', requireDatabase, listContracts);
router.get('/:id', validateObjectIdParam('id'), requireDatabase, getContractById);
router.post('/', validateBody(createContractSchema), requireDatabase, createContract);
router.put('/:id', validateObjectIdParam('id'), validateBody(updateContractSchema), requireDatabase, updateContract);
router.delete('/:id', validateObjectIdParam('id'), requireDatabase, deleteContract);

export default router;
