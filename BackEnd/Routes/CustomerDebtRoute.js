import express from 'express';
import { auth } from '../middleware/auth.js';
import { getCustomerDebt } from '../controlles/CustomerDebt.js';
import { customerDebtPaymentOptions, payCustomerDebt } from '../controlles/CustomerDebtPayments.js';
const router = express.Router();
router.get('/payment-options', auth, customerDebtPaymentOptions);
router.post('/payments', auth, payCustomerDebt);
router.get('/', auth, getCustomerDebt);
export default router;
