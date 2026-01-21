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

// Get all stages for current user
export const getStages = query({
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

    const stages = await ctx.db
      .query('funnelStages')
      .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
      .collect()

    return stages.sort((a, b) => a.order - b.order)
  },
})

// Get stage by ID
export const getStage = query({
  args: { stageId: v.id('funnelStages') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.stageId)
  },
})

// Create new stage
export const createStage = mutation({
  args: {
    name: v.string(),
    color: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    // Get current max order
    const stages = await ctx.db
      .query('funnelStages')
      .withIndex('by_owner', (q) => q.eq('ownerId', userId))
      .collect()

    const maxOrder = stages.reduce((max, s) => Math.max(max, s.order), -1)

    return await ctx.db.insert('funnelStages', {
      name: args.name,
      color: args.color,
      order: maxOrder + 1,
      ownerId: userId,
      isDefault: false,
    })
  },
})

// Update stage
export const updateStage = mutation({
  args: {
    stageId: v.id('funnelStages'),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const stage = await ctx.db.get(args.stageId)
    if (!stage) {
      throw new Error('Stage not found')
    }

    if (stage.ownerId !== userId) {
      throw new Error('Only the owner can edit this stage')
    }

    const { stageId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    )

    await ctx.db.patch(stageId, filteredUpdates)
    return stageId
  },
})

// Reorder stages
export const reorderStages = mutation({
  args: {
    stageIds: v.array(v.id('funnelStages')),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    // Verify all stages belong to user
    for (const stageId of args.stageIds) {
      const stage = await ctx.db.get(stageId)
      if (!stage || stage.ownerId !== userId) {
        throw new Error('Invalid stage')
      }
    }

    // Update order
    for (let i = 0; i < args.stageIds.length; i++) {
      await ctx.db.patch(args.stageIds[i], { order: i })
    }

    return true
  },
})

// Delete stage
export const deleteStage = mutation({
  args: { stageId: v.id('funnelStages') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const stage = await ctx.db.get(args.stageId)
    if (!stage) {
      throw new Error('Stage not found')
    }

    if (stage.ownerId !== userId) {
      throw new Error('Only the owner can delete this stage')
    }

    // Check if any leads are in this stage
    const leads = await ctx.db
      .query('leads')
      .withIndex('by_stage', (q) => q.eq('stageId', args.stageId))
      .collect()

    if (leads.length > 0) {
      throw new Error('Cannot delete stage with leads. Move leads first.')
    }

    await ctx.db.delete(args.stageId)

    // Reorder remaining stages
    const remainingStages = await ctx.db
      .query('funnelStages')
      .withIndex('by_owner', (q) => q.eq('ownerId', userId))
      .collect()

    const sortedStages = remainingStages.sort((a, b) => a.order - b.order)
    for (let i = 0; i < sortedStages.length; i++) {
      if (sortedStages[i].order !== i) {
        await ctx.db.patch(sortedStages[i]._id, { order: i })
      }
    }

    return args.stageId
  },
})

// Reset to default stages
export const resetToDefaultStages = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getCurrentUserId(ctx)

    // Check for existing leads
    const leads = await ctx.db
      .query('leads')
      .withIndex('by_owner', (q) => q.eq('ownerId', userId))
      .collect()

    if (leads.length > 0) {
      throw new Error('Cannot reset stages while leads exist')
    }

    // Delete existing stages
    const stages = await ctx.db
      .query('funnelStages')
      .withIndex('by_owner', (q) => q.eq('ownerId', userId))
      .collect()

    for (const stage of stages) {
      await ctx.db.delete(stage._id)
    }

    // Create default stages
    const defaultStages = [
      { name: 'Awareness', order: 0, color: '#6366f1' },
      { name: 'Interest', order: 1, color: '#8b5cf6' },
      { name: 'Decision', order: 2, color: '#d946ef' },
      { name: 'Purchase', order: 3, color: '#22c55e' },
      { name: 'Retention', order: 4, color: '#0ea5e9' },
    ]

    const newStageIds: Id<'funnelStages'>[] = []
    for (const stage of defaultStages) {
      const id = await ctx.db.insert('funnelStages', {
        ...stage,
        ownerId: userId,
        isDefault: true,
      })
      newStageIds.push(id)
    }

    return newStageIds
  },
})
