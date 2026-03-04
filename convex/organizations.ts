import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import type { Id } from './_generated/dataModel'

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

const organizationTypeFilter = v.optional(v.union(
  v.literal('school'),
  v.literal('vendor'),
  v.literal('business_partner'),
  v.literal('logistics')
))

// List organizations visible to current user
export const listOrganizations = query({
  args: {
    type: v.optional(organizationTypeFilter),
    search: v.optional(v.string()),
  },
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

    // Get all organizations
    let organizations = await ctx.db.query('organizations').collect()

    // Filter by type if specified
    if (args.type) {
      organizations = organizations.filter((o) => o.type === args.type)
    }

    // Get organizations shared with user
    const shares = await ctx.db
      .query('organizationShares')
      .withIndex('by_shared_with', (q) => q.eq('sharedWithUserId', user._id))
      .collect()
    const sharedOrgIds = new Set(shares.map((s) => s.organizationId.toString()))

    // Filter by visibility
    organizations = organizations.filter(
      (o) =>
        o.visibility === 'public' ||
        o.ownerId === user._id ||
        sharedOrgIds.has(o._id.toString())
    )

    // Simple search filter
    if (args.search) {
      const searchLower = args.search.toLowerCase()
      organizations = organizations.filter(
        (o) =>
          o.name.toLowerCase().includes(searchLower) ||
          o.city?.toLowerCase().includes(searchLower)
      )
    }

    // Get contact counts for each organization
    const orgsWithCounts = await Promise.all(
      organizations.map(async (org) => {
        const contacts = await ctx.db
          .query('contacts')
          .withIndex('by_organization', (q) => q.eq('organizationId', org._id))
          .collect()

        return {
          ...org,
          contactCount: contacts.length,
        }
      })
    )

    return orgsWithCounts
  },
})

// Get single organization by ID
export const getOrganization = query({
  args: { organizationId: v.id('organizations') },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return null
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return null
    }

    const organization = await ctx.db.get(args.organizationId)
    if (!organization) {
      return null
    }

    // Check visibility
    if (organization.visibility === 'private' && organization.ownerId !== user._id) {
      const share = await ctx.db
        .query('organizationShares')
        .withIndex('by_organization_and_user', (q) =>
          q.eq('organizationId', organization._id).eq('sharedWithUserId', user._id)
        )
        .unique()

      if (!share) {
        return null
      }
    }

    // Get owner
    const owner = await ctx.db.get(organization.ownerId)

    // Get contacts
    const contacts = await ctx.db
      .query('contacts')
      .withIndex('by_organization', (q) =>
        q.eq('organizationId', organization._id)
      )
      .collect()

    return {
      ...organization,
      owner,
      contacts,
    }
  },
})

// Create new organization
export const createOrganization = mutation({
  args: {
    name: v.string(),
    type: organizationTypeFilter,
    website: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zipCode: v.optional(v.string()),
    country: v.optional(v.string()),
    notes: v.optional(v.string()),
    visibility: v.union(v.literal('public'), v.literal('private')),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    return await ctx.db.insert('organizations', {
      ...args,
      ownerId: userId,
    })
  },
})

// Update organization
export const updateOrganization = mutation({
  args: {
    organizationId: v.id('organizations'),
    name: v.optional(v.string()),
    type: v.optional(organizationTypeFilter),
    website: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zipCode: v.optional(v.string()),
    country: v.optional(v.string()),
    notes: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal('public'), v.literal('private'))),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const organization = await ctx.db.get(args.organizationId)
    if (!organization) {
      throw new Error('Organization not found')
    }

    if (organization.ownerId !== userId) {
      throw new Error('Only the owner can edit this organization')
    }

    const { organizationId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, val]: [string, unknown]) => val !== undefined)
    )

    await ctx.db.patch(organizationId, filteredUpdates)
    return organizationId
  },
})

// Delete organization
export const deleteOrganization = mutation({
  args: { organizationId: v.id('organizations') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const organization = await ctx.db.get(args.organizationId)
    if (!organization) {
      throw new Error('Organization not found')
    }

    if (organization.ownerId !== userId) {
      throw new Error('Only the owner can delete this organization')
    }

    // Remove organization from associated contacts
    const contacts = await ctx.db
      .query('contacts')
      .withIndex('by_organization', (q) =>
        q.eq('organizationId', args.organizationId)
      )
      .collect()

    for (const contact of contacts) {
      await ctx.db.patch(contact._id, { organizationId: undefined })
    }

    // Delete associated shares
    const shares = await ctx.db
      .query('organizationShares')
      .withIndex('by_organization', (q) =>
        q.eq('organizationId', args.organizationId)
      )
      .collect()

    for (const share of shares) {
      await ctx.db.delete(share._id)
    }

    await ctx.db.delete(args.organizationId)
    return args.organizationId
  },
})
