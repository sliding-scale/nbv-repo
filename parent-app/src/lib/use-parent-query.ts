import { useConvexAuth, useQuery } from 'convex/react';
import type { FunctionReference } from 'convex/server';

/** Parent queries need the live connection. Skip them until that session is ready. */
export function useParentQuery<Query extends FunctionReference<'query'>>(query: Query) {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(query, isAuthenticated ? {} : 'skip');
}
