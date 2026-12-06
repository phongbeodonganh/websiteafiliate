import { loadEnvConfig } from '@next/env';
import mongoose from 'mongoose';
import { migrateLegacyIntegrations } from '../src/lib/integrations/migration';
import { IntegrationError } from '../src/lib/integrations/store';

async function run() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
    throw new IntegrationError('Usage: npx tsx scripts/migrate-integrations.ts [--apply]');
  }
  loadEnvConfig(process.cwd(), false, {
    info: () => {},
    error: () => { throw new IntegrationError('Could not load the environment configuration.'); },
  });
  if (!process.env.MONGODB_URI) throw new IntegrationError('Set MONGODB_URI to the intended database before importing.');
  const apply = args[0] === '--apply';
  const results = await migrateLegacyIntegrations(process.env, apply);
  console.log(apply ? 'Integration migration:' : 'Integration migration preview:');
  if (!results.length) console.log('No legacy integrations found.');
  for (const { kind, status } of results) console.log(kind + ' ' + status);
}

run().catch((error: unknown) => {
  const message = error instanceof IntegrationError ? error.message : 'Check the database connection, legacy settings, and INTEGRATIONS_MASTER_KEY.';
  console.error('Integration migration failed. ' + message);
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
});
