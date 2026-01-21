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

// List leads for current user
export const listLeads = query({
  args: {
    status: v.optional(
      v.union(v.literal('open'), v.literal('won'), v.literal('lost'))
    ),
    stageId: v.optional(v.id('funnelStages')),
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

    let leads = await ctx.db
      .query('leads')
      .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
      .collect()

    // Filter by status
    if (args.status) {
      leads = leads.filter((l) => l.status === args.status)
    }

    // Filter by stage
    if (args.stageId) {
      leads = leads.filter((l) => l.stageId === args.stageId)
    }

    // Enrich with contact and stage details
    const leadsWithDetails = await Promise.all(
      leads.map(async (lead) => {
        const contact = await ctx.db.get(lead.contactId)
        const stage = await ctx.db.get(lead.stageId)

        // Get primary email for contact
        let primaryEmail = null
        if (contact) {
          const emails = await ctx.db
            .query('contactEmails')
            .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
            .collect()
          primaryEmail = emails.find((e) => e.isPrimary)?.email || emails[0]?.email
        }

        // Get organization
        let organization = null
        if (contact?.organizationId) {
          organization = await ctx.db.get(contact.organizationId)
        }

        return {
          ...lead,
          contact: contact
            ? {
                ...contact,
                primaryEmail,
              }
            : null,
          stage,
          organization,
        }
      })
    )

    return leadsWithDetails
  },
})

// Get leads grouped by stage (for kanban board)
export const getLeadsByStage = query({
  args: {
    status: v.optional(
      v.union(v.literal('open'), v.literal('won'), v.literal('lost'))
    ),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return { stages: [], leadsByStage: {} }
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return { stages: [], leadsByStage: {} }
    }

    // Get stages
    const stages = await ctx.db
      .query('funnelStages')
      .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
      .collect()

    const sortedStages = stages.sort((a, b) => a.order - b.order)

    // Get leads
    let leads = await ctx.db
      .query('leads')
      .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
      .collect()

    // Filter by status (default to open)
    const statusFilter = args.status || 'open'
    leads = leads.filter((l) => l.status === statusFilter)

    // Group leads by stage
    const leadsByStage: Record<string, typeof leads> = {}
    for (const stage of sortedStages) {
      leadsByStage[stage._id] = []
    }

    // Enrich leads and group
    for (const lead of leads) {
      const contact = await ctx.db.get(lead.contactId)

      let primaryEmail = null
      if (contact) {
        const emails = await ctx.db
          .query('contactEmails')
          .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
          .collect()
        primaryEmail = emails.find((e) => e.isPrimary)?.email || emails[0]?.email
      }

      let organization = null
      if (contact?.organizationId) {
        organization = await ctx.db.get(contact.organizationId)
      }

      const enrichedLead = {
        ...lead,
        contact: contact
          ? {
              ...contact,
              primaryEmail,
            }
          : null,
        organization,
      }

      if (leadsByStage[lead.stageId]) {
        leadsByStage[lead.stageId].push(enrichedLead as any)
      }
    }

    return { stages: sortedStages, leadsByStage }
  },
})

// Get single lead by ID
export const getLead = query({
  args: { leadId: v.id('leads') },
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

    const lead = await ctx.db.get(args.leadId)
    if (!lead || lead.ownerId !== user._id) {
      return null
    }

    const contact = await ctx.db.get(lead.contactId)
    const stage = await ctx.db.get(lead.stageId)

    let emails: any[] = []
    let organization = null

    if (contact) {
      emails = await ctx.db
        .query('contactEmails')
        .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
        .collect()

      if (contact.organizationId) {
        organization = await ctx.db.get(contact.organizationId)
      }
    }

    return {
      ...lead,
      contact: contact
        ? {
            ...contact,
            emails,
          }
        : null,
      stage,
      organization,
    }
  },
})

// Create new lead
export const createLead = mutation({
  args: {
    title: v.string(),
    contactId: v.id('contacts'),
    stageId: v.id('funnelStages'),
    expectedValue: v.optional(v.number()),
    expectedCloseDate: v.optional(v.string()),
    probability: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    // Verify contact exists and is accessible
    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      throw new Error('Contact not found')
    }

    // Verify stage belongs to user
    const stage = await ctx.db.get(args.stageId)
    if (!stage || stage.ownerId !== userId) {
      throw new Error('Invalid stage')
    }

    return await ctx.db.insert('leads', {
      ...args,
      ownerId: userId,
      status: 'open',
    })
  },
})

// Update lead
export const updateLead = mutation({
  args: {
    leadId: v.id('leads'),
    title: v.optional(v.string()),
    stageId: v.optional(v.id('funnelStages')),
    expectedValue: v.optional(v.number()),
    expectedCloseDate: v.optional(v.string()),
    probability: v.optional(v.number()),
    notes: v.optional(v.string()),
    status: v.optional(
      v.union(v.literal('open'), v.literal('won'), v.literal('lost'))
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead) {
      throw new Error('Lead not found')
    }

    if (lead.ownerId !== userId) {
      throw new Error('Only the owner can edit this lead')
    }

    // If changing stage, verify it belongs to user
    if (args.stageId) {
      const stage = await ctx.db.get(args.stageId)
      if (!stage || stage.ownerId !== userId) {
        throw new Error('Invalid stage')
      }
    }

    const { leadId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    )

    await ctx.db.patch(leadId, filteredUpdates)
    return leadId
  },
})

// Move lead to stage (for drag and drop)
export const moveLeadToStage = mutation({
  args: {
    leadId: v.id('leads'),
    stageId: v.id('funnelStages'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead || lead.ownerId !== userId) {
      throw new Error('Lead not found or unauthorized')
    }

    const stage = await ctx.db.get(args.stageId)
    if (!stage || stage.ownerId !== userId) {
      throw new Error('Invalid stage')
    }

    await ctx.db.patch(args.leadId, { stageId: args.stageId })
    return args.leadId
  },
})

// Mark lead as won
export const markLeadWon = mutation({
  args: { leadId: v.id('leads') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead || lead.ownerId !== userId) {
      throw new Error('Lead not found or unauthorized')
    }

    await ctx.db.patch(args.leadId, { status: 'won' })
    return args.leadId
  },
})

// Mark lead as lost
export const markLeadLost = mutation({
  args: { leadId: v.id('leads') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead || lead.ownerId !== userId) {
      throw new Error('Lead not found or unauthorized')
    }

    await ctx.db.patch(args.leadId, { status: 'lost' })
    return args.leadId
  },
})

// Reopen lead
export const reopenLead = mutation({
  args: { leadId: v.id('leads') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead || lead.ownerId !== userId) {
      throw new Error('Lead not found or unauthorized')
    }

    await ctx.db.patch(args.leadId, { status: 'open' })
    return args.leadId
  },
})

// Delete lead
export const deleteLead = mutation({
  args: { leadId: v.id('leads') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lead = await ctx.db.get(args.leadId)
    if (!lead) {
      throw new Error('Lead not found')
    }

    if (lead.ownerId !== userId) {
      throw new Error('Only the owner can delete this lead')
    }

    await ctx.db.delete(args.leadId)
    return args.leadId
  },
})

// Get lead statistics
export const getLeadStats = query({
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

    if (!user) {
      return null
    }

    const leads = await ctx.db
      .query('leads')
      .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
      .collect()

    const openLeads = leads.filter((l) => l.status === 'open')
    const wonLeads = leads.filter((l) => l.status === 'won')
    const lostLeads = leads.filter((l) => l.status === 'lost')

    const totalExpectedValue = openLeads.reduce(
      (sum, l) => sum + (l.expectedValue || 0),
      0
    )
    const totalWonValue = wonLeads.reduce(
      (sum, l) => sum + (l.expectedValue || 0),
      0
    )

    return {
      total: leads.length,
      open: openLeads.length,
      won: wonLeads.length,
      lost: lostLeads.length,
      totalExpectedValue,
      totalWonValue,
      conversionRate:
        wonLeads.length + lostLeads.length > 0
          ? (wonLeads.length / (wonLeads.length + lostLeads.length)) * 100
          : 0,
    }
  },
})
