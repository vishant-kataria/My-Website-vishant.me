import { admin } from '../server/auth/admin.mjs';
export default function handler(req,res) {
  return admin(req,res,req.query.action);
}
