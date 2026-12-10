import 'server-only';

import { getAuthUser } from '@/lib/auth';
import { UserModel } from '@/lib/db/models';
import { IntegrationError } from './store';

export async function requireIntegrationAdmin(req: Request) {
  const user = await getAuthUser(req);
  if (!user) throw new IntegrationError('Sign in to manage integrations.', 401);
  // The database role can change before the current session expires.
  if (!await UserModel.exists({ _id: String(user.userId), role: 'admin', status: 'active' })) {
    throw new IntegrationError('Only administrators can manage integrations.', 403);
  }
  return user;
}
