import { assertIntegrationDatabase } from './assert-integration-database';

// setupFiles runs before test modules and setupFilesAfterEnv, even when
// Jest is invoked directly instead of through package.json.
assertIntegrationDatabase();
