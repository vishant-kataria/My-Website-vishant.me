import { admin } from '../password verification/admin.mjs';
export default function handler(req,res) {
  return admin(req,res,req.query.action);
}
