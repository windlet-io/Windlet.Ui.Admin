import { builtinEnvironments, type Environment } from 'vitest/runtime';

export default { ...builtinEnvironments.node, name: 'client', viteEnvironment: 'client' } satisfies Environment;
