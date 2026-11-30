import mongoose from 'mongoose';
import Client from '../models/Client.js';
import UserCredit from '../models/userCidit.js';
import { matchingClientCredits, clientPhoneKey } from '../../shared/tailoringCredit.js';

const fail = (message, status = 409) => Object.assign(new Error(message), { status });
export async function creditClient(id, owner) {
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) throw fail('customerLinkInvalid', 400);
  const client = await Client.findOne({ _id: id, idAdmin: owner });
  if (!client) throw fail('customerLinkUnavailable', 404);
  return client;
}
export async function linkedCredit(client, owner) {
  const matches = matchingClientCredits(client, await UserCredit.find({ idUser: owner }));
  if (matches.length > 1) throw fail('customerLinkAmbiguous');
  return matches[0] || null;
}
async function attach(account, client, owner) {
  if (String(account.clientId || '') === String(client._id)) return account;
  if (account.clientId) throw fail('customerLinkConflict');
  try {
    const linked = await UserCredit.findOneAndUpdate({ _id: account._id, idUser: owner, $or: [{ clientId: { $exists: false } }, { clientId: null }] }, { $set: { clientId: client._id }, $inc: { __v: 1 } }, { new: true, runValidators: true });
    if (linked) return linked;
  } catch (error) { if (error.code !== 11000) throw error; }
  const current = await UserCredit.findOne({ _id: account._id, idUser: owner });
  if (String(current?.clientId || '') === String(client._id)) return current;
  throw fail('customerLinkConflict');
}
// Called only on submit, after sale validation. Existing money/history is never
// copied or reset: both views point at the same credit account.
export async function ensureClientCredit(client, owner, actor, { allowCreate = true } = {}) {
  const account = await linkedCredit(client, owner);
  if (account) return attach(account, client, owner);
  if (!allowCreate) throw fail('customerLinkCreateForbidden', 403);
  try {
    return await UserCredit.create({ _id: client._id, idUser: owner, clientId: client._id, name: client.name, phone: client.phone, cin: client.cin || '', createdBy: actor });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const current = await linkedCredit(client, owner);
    if (!current) throw fail('customerLinkConflict');
    return attach(current, client, owner);
  }
}
export async function importCreditClient(accountId, input, owner, createdBy) {
  if (typeof accountId !== 'string' || !mongoose.isObjectIdOrHexString(accountId)) throw fail('customerLinkInvalid', 400);
  const account = await UserCredit.findOne({ _id: accountId, idUser: owner });
  if (!account) throw fail('customerLinkUnavailable', 404);
  let client;
  if (account.clientId) {
    client = await Client.findOne({ _id: account.clientId, idAdmin: owner });
    if (!client) throw fail('customerLinkConflict');
    return client;
  }
  // Recover a retry of an import before considering legacy identity matches.
  client = await Client.findOne({ _id: account._id, idAdmin: owner, createdFromCreditAccountId: account._id });
  if (!client) {
    const phone = clientPhoneKey(account.phone), cin = String(account.cin || '').trim().toUpperCase();
    const matches = (await Client.find({ idAdmin: owner })).filter(row => cin && String(row.cin || '').trim().toUpperCase() === cin || phone.length >= 6 && clientPhoneKey(row.phone) === phone);
    if (matches.length > 1) throw fail('customerLinkAmbiguous');
    client = matches[0];
  }
  const target = client || { ...input, _id: account._id };
  const existing = await linkedCredit(target, owner);
  if (existing && String(existing._id) !== String(account._id)) throw fail('customerLinkConflict');
  if (!client) {
    try { client = await Client.create({ ...input, _id: account._id, idAdmin: owner, createdBy, createdFromCreditAccountId: account._id }); }
    catch (error) {
      if (error.code !== 11000) throw error;
      client = await Client.findOne({ _id: account._id, idAdmin: owner, createdFromCreditAccountId: account._id });
      if (!client) throw fail('customerLinkConflict');
    }
  }
  await attach(account, client, owner);
  return client;
}
