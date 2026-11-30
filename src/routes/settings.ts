import { Hono } from 'hono';
import type {
  SettingsValidationRequest,
  SettingsValidationResponse,
} from '@devvit/web/shared';

import { limitError } from '../server/limits';

export const settings = new Hono();

// Checks a karma or comment limit when a moderator saves the settings.
settings.post('/validate-limit', async (c) => {
  const { value } = await c.req.json<SettingsValidationRequest<number>>();
  const error = limitError(value);
  return c.json<SettingsValidationResponse>(
    error === undefined ? { success: true } : { success: false, error },
    200
  );
});
