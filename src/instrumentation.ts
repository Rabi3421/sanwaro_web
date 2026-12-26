import type { Instrumentation } from 'next';

/** Every unexpected server error, from any page, action or route. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { reportError } = await import('./server/error-alert');
  // The route's pattern, not the real address: that can hold a one-time link.
  await reportError(err, `${request.method} ${context.routePath} (${context.routeType})`);
};
