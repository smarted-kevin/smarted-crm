import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { Id } from './_generated/dataModel'

// Helper to get current user ID
async function getCurrentUserId(ctx: any): Promise<Id<'users'>> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error('Unauthorized')
  }

  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q: any) => q.eq('clerkId', identity.subject))
    .unique()

  if (!user) {
    throw new Error('User not found')
  }

  return user._id
}

// Get users a contact is shared with
export const getContactShares = query({
  args: { contactId: v.id('contacts') },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return []
    }

    const contact = await ctx.db.get(args.contactId)
    if (!contact || contact.ownerId !== user._id) {
      return []
    }

    const shares = await ctx.db
      .query('contactShares')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()

    // Get user details for each share
    const sharesWithUsers = await Promise.all(
      shares.map(async (share) => {
        const sharedWithUser = await ctx.db.get(share.sharedWithUserId)
        return {
          ...share,
          sharedWithUser,
        }
      })
    )

    return sharesWithUsers
  },
})

// Share contact with a user
export const shareContact = mutation({
  args: {
    contactId: v.id('contacts'),
    sharedWithUserId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      throw new Error('Contact not found')
    }

    if (contact.ownerId !== userId) {
      throw new Error('Only the owner can share this contact')
    }

    // Check if already shared
    const existingShare = await ctx.db
      .query('contactShares')
      .withIndex('by_contact_and_user', (q) =>
        q.eq('contactId', args.contactId).eq('sharedWithUserId', args.sharedWithUserId)
      )
      .unique()

    if (existingShare) {
      return existingShare._id
    }

    return await ctx.db.insert('contactShares', {
      contactId: args.contactId,
      sharedWithUserId: args.sharedWithUserId,
      sharedByUserId: userId,
    })
  },
})

// Unshare contact
export const unshareContact = mutation({
  args: {
    contactId: v.id('contacts'),
    sharedWithUserId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact || contact.ownerId !== userId) {
      throw new Error('Only the owner can unshare this contact')
    }

    const share = await ctx.db
      .query('contactShares')
      .withIndex('by_contact_and_user', (q) =>
        q.eq('contactId', args.contactId).eq('sharedWithUserId', args.sharedWithUserId)
      )
      .unique()

    if (share) {
      await ctx.db.delete(share._id)
    }

    return true
  },
})

// Get users an organization is shared with
export const getOrganizationShares = query({
  args: { organizationId: v.id('organizations') },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return []
    }

    const organization = await ctx.db.get(args.organizationId)
    if (!organization || organization.ownerId !== user._id) {
      return []
    }

    const shares = await ctx.db
      .query('organizationShares')
      .withIndex('by_organization', (q) => q.eq('organizationId', args.organizationId))
      .collect()

    // Get user details for each share
    const sharesWithUsers = await Promise.all(
      shares.map(async (share) => {
        const sharedWithUser = await ctx.db.get(share.sharedWithUserId)
        return {
          ...share,
          sharedWithUser,
        }
      })
    )

    return sharesWithUsers
  },
})

// Share organization with a user
export const shareOrganization = mutation({
  args: {
    organizationId: v.id('organizations'),
    sharedWithUserId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const organization = await ctx.db.get(args.organizationId)
    if (!organization) {
      throw new Error('Organization not found')
    }

    if (organization.ownerId !== userId) {
      throw new Error('Only the owner can share this organization')
    }

    // Check if already shared
    const existingShare = await ctx.db
      .query('organizationShares')
      .withIndex('by_organization_and_user', (q) =>
        q
          .eq('organizationId', args.organizationId)
          .eq('sharedWithUserId', args.sharedWithUserId)
      )
      .unique()

    if (existingShare) {
      return existingShare._id
    }

    return await ctx.db.insert('organizationShares', {
      organizationId: args.organizationId,
      sharedWithUserId: args.sharedWithUserId,
      sharedByUserId: userId,
    })
  },
})

// Unshare organization
export const unshareOrganization = mutation({
  args: {
    organizationId: v.id('organizations'),
    sharedWithUserId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const organization = await ctx.db.get(args.organizationId)
    if (!organization || organization.ownerId !== userId) {
      throw new Error('Only the owner can unshare this organization')
    }

    const share = await ctx.db
      .query('organizationShares')
      .withIndex('by_organization_and_user', (q) =>
        q
          .eq('organizationId', args.organizationId)
          .eq('sharedWithUserId', args.sharedWithUserId)
      )
      .unique()

    if (share) {
      await ctx.db.delete(share._id)
    }

    return true
  },
})

// Get contacts shared with me
export const getContactsSharedWithMe = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return []
    }

    const shares = await ctx.db
      .query('contactShares')
      .withIndex('by_shared_with', (q) => q.eq('sharedWithUserId', user._id))
      .collect()

    const contacts = await Promise.all(
      shares.map(async (share) => {
        const contact = await ctx.db.get(share.contactId)
        const sharedBy = await ctx.db.get(share.sharedByUserId)
        return {
          ...contact,
          sharedBy,
          shareId: share._id,
        }
      })
    )

    return contacts.filter((c) => c !== null)
  },
})

// Get organizations shared with me
export const getOrganizationsSharedWithMe = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return []
    }

    const shares = await ctx.db
      .query('organizationShares')
      .withIndex('by_shared_with', (q) => q.eq('sharedWithUserId', user._id))
      .collect()

    const organizations = await Promise.all(
      shares.map(async (share) => {
        const organization = await ctx.db.get(share.organizationId)
        const sharedBy = await ctx.db.get(share.sharedByUserId)
        return {
          ...organization,
          sharedBy,
          shareId: share._id,
        }
      })
    )

    return organizations.filter((o) => o !== null)
  },
})
