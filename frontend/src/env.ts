import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	HANKO_API_URL: { schema: (input) => input ?? '' },
	MOCK_MODE: { schema: (input) => input ?? '' },
	WINDLET_API_URL: { schema: (input) => input ?? '' },
	FLEET_TENANT_ID: { schema: (input) => input ?? '' }
});
