import { v } from 'convex/values'
import { internalMutation, mutation, query } from './_generated/server'
import type { Id } from './_generated/dataModel'

// Get current authenticated user
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return null
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    return user
  },
})

// Get user by ID
export const getUser = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId)
  },
})

// Get all active users (for sharing dropdowns, etc.)
export const listActiveUsers = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    return await ctx.db
      .query('users')
      .filter((q) => q.eq(q.field('isActive'), true))
      .collect()
  },
})

// Sync user from Clerk webhook or on first login
export const syncUser = mutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existingUser = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', args.clerkId))
      .unique()

    if (existingUser) {
      // Update existing user
      await ctx.db.patch(existingUser._id, {
        email: args.email,
        firstName: args.firstName,
        lastName: args.lastName,
        imageUrl: args.imageUrl,
      })
      return existingUser._id
    }

    // Create new user with default role
    const userId = await ctx.db.insert('users', {
      clerkId: args.clerkId,
      email: args.email,
      firstName: args.firstName,
      lastName: args.lastName,
      imageUrl: args.imageUrl,
      role: 'sales', // Default role
      isActive: true,
    })

    // Create default funnel stages for new user
    const defaultStages = [
      { name: 'Awareness', order: 0, color: '#6366f1' },
      { name: 'Interest', order: 1, color: '#8b5cf6' },
      { name: 'Decision', order: 2, color: '#d946ef' },
      { name: 'Purchase', order: 3, color: '#22c55e' },
      { name: 'Retention', order: 4, color: '#0ea5e9' },
    ]

    for (const stage of defaultStages) {
      await ctx.db.insert('funnelStages', {
        ...stage,
        ownerId: userId,
        isDefault: true,
      })
    }

    return userId
  },
})

// Update user role (admin only)
export const updateUserRole = mutation({
  args: {
    userId: v.id('users'),
    role: v.union(
      v.literal('admin'),
      v.literal('sales'),
      v.literal('logistics'),
      v.literal('accounting'),
      v.literal('marketing'),
      v.literal('support')
    ),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      throw new Error('Unauthorized')
    }

    const currentUser = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('Only admins can update user roles')
    }

    await ctx.db.patch(args.userId, { role: args.role })
    return args.userId
  },
})

// Deactivate user (admin only)
export const deactivateUser = mutation({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      throw new Error('Unauthorized')
    }

    const currentUser = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('Only admins can deactivate users')
    }

    await ctx.db.patch(args.userId, { isActive: false })
    return args.userId
  },
})

// Internal mutation for Clerk webhook
export const upsertFromClerk = internalMutation({
  args: {
    clerkId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existingUser = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', args.clerkId))
      .unique()

    if (existingUser) {
      await ctx.db.patch(existingUser._id, {
        email: args.email,
        firstName: args.firstName,
        lastName: args.lastName,
        imageUrl: args.imageUrl,
      })
      return existingUser._id
    }

    const userId = await ctx.db.insert('users', {
      clerkId: args.clerkId,
      email: args.email,
      firstName: args.firstName,
      lastName: args.lastName,
      imageUrl: args.imageUrl,
      role: 'sales',
      isActive: true,
    })

    // Create default funnel stages
    const defaultStages = [
      { name: 'Awareness', order: 0, color: '#6366f1' },
      { name: 'Interest', order: 1, color: '#8b5cf6' },
      { name: 'Decision', order: 2, color: '#d946ef' },
      { name: 'Purchase', order: 3, color: '#22c55e' },
      { name: 'Retention', order: 4, color: '#0ea5e9' },
    ]

    for (const stage of defaultStages) {
      await ctx.db.insert('funnelStages', {
        ...stage,
        ownerId: userId,
        isDefault: true,
      })
    }

    return userId
  },
})
