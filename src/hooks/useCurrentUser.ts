import { useQuery, useMutation, useConvexAuth } from 'convex/react'
import { useUser } from '@clerk/tanstack-react-start'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'

/**
 * Hook to get the current user from Convex, syncing with Clerk.
 * IMPORTANT: This hook must only be used in components that render after
 * the ConvexProviderWithClerk is mounted (client-side only).
 */
export function useCurrentUser() {
  const { user: clerkUser, isLoaded: isClerkLoaded } = useUser()
  const { isAuthenticated: isConvexAuthenticated, isLoading: isConvexLoading } = useConvexAuth()
  
  // Only query when Convex auth is ready
  const currentUser = useQuery(
    api.users.getCurrentUser,
    isConvexAuthenticated ? {} : 'skip'
  )
  const syncUser = useMutation(api.users.syncUser)

  useEffect(() => {
    if (isClerkLoaded && clerkUser && isConvexAuthenticated && currentUser === null) {
      // Sync user to Convex if they don't exist yet
      syncUser({
        clerkId: clerkUser.id,
        email: clerkUser.primaryEmailAddress?.emailAddress || '',
        firstName: clerkUser.firstName || undefined,
        lastName: clerkUser.lastName || undefined,
        imageUrl: clerkUser.imageUrl || undefined,
      })
    }
  }, [isClerkLoaded, clerkUser, isConvexAuthenticated, currentUser, syncUser])

  return {
    user: currentUser,
    clerkUser,
    isLoading: !isClerkLoaded || isConvexLoading || (isConvexAuthenticated && currentUser === undefined),
    isAuthenticated: isConvexAuthenticated,
  }
}
