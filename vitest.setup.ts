import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Testing Library only auto-cleans with test globals enabled; unmount rendered trees between tests.
afterEach(() => cleanup());
