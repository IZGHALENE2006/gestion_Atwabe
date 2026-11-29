import express from 'express';
import { auth } from '../middleware/auth.js';
import { getCustomerDebt } from '../controlles/CustomerDebt.js';
const router = express.Router();
router.get('/', auth, getCustomerDebt);
export default router;
