import express from 'express';
import Client from '../models/Client.js';
import UserCredit from '../models/userCidit.js';
import Employee from '../models/EmployeModele.js';
import { auth } from '../middleware/auth.js';
import { creditAccessFor } from '../utils/creditAccess.js';
import { canReadCustomerLinks } from '../../shared/customerLinks.js';
import { matchingClientCredits } from '../../shared/tailoringCredit.js';

const router = express.Router();
router.get('/', auth, async (req, res) => {
  try {
    const { ownerId } = await creditAccessFor(req);
    const employee = req.user.role === 'Employe' ? await Employee.findById(req.user.id) : null;
    if (!canReadCustomerLinks(req.user.role, employee, req.query.source, req.query.context)) return res.status(403).json({ message: 'forbidden' });
    const accounts = await UserCredit.find({ idUser: ownerId }).select('_id clientId name phone cin email').sort({ name: 1 }).lean();
    const clients = await Client.find({ idAdmin: ownerId }).select('_id name phone cin').sort({ name: 1 }).lean();
    const identity = row => ({ _id: row._id, name: row.name, phone: row.phone || '', cin: row.cin || '' });
    const rows = req.query.source === 'credit' ? accounts.map(row => ({ ...identity(row), email: row.email || '', clientId: row.clientId || '' })) : clients.map(row => {
      const matches = matchingClientCredits(row, accounts);
      return { ...identity(row), creditUserId: matches.length === 1 ? matches[0]._id : '', ambiguous: matches.length > 1 };
    });
    res.set('Cache-Control', 'no-store').json({ rows });
  } catch (error) { res.status(error.status || 500).json({ message: error.status ? error.message : 'customerLinkLoadFailed' }); }
});
export default router;
