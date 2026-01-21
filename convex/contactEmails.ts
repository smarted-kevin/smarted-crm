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

// Get emails for a contact
export const getEmailsByContact = query({
  args: { contactId: v.id('contacts') },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('contactEmails')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()
  },
})

// Add email to contact
export const addEmail = mutation({
  args: {
    contactId: v.id('contacts'),
    email: v.string(),
    isPrimary: v.boolean(),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      throw new Error('Contact not found')
    }

    if (contact.ownerId !== userId) {
      throw new Error('Only the owner can add emails to this contact')
    }

    // If this is primary, unset other primary emails
    if (args.isPrimary) {
      const existingEmails = await ctx.db
        .query('contactEmails')
        .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
        .collect()

      for (const email of existingEmails) {
        if (email.isPrimary) {
          await ctx.db.patch(email._id, { isPrimary: false })
        }
      }
    }

    return await ctx.db.insert('contactEmails', {
      contactId: args.contactId,
      email: args.email,
      isPrimary: args.isPrimary,
      label: args.label,
    })
  },
})

// Update email
export const updateEmail = mutation({
  args: {
    emailId: v.id('contactEmails'),
    email: v.optional(v.string()),
    isPrimary: v.optional(v.boolean()),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const emailRecord = await ctx.db.get(args.emailId)
    if (!emailRecord) {
      throw new Error('Email not found')
    }

    const contact = await ctx.db.get(emailRecord.contactId)
    if (!contact || contact.ownerId !== userId) {
      throw new Error('Only the owner can update emails')
    }

    // If setting as primary, unset other primary emails
    if (args.isPrimary) {
      const existingEmails = await ctx.db
        .query('contactEmails')
        .withIndex('by_contact', (q) => q.eq('contactId', emailRecord.contactId))
        .collect()

      for (const email of existingEmails) {
        if (email.isPrimary && email._id !== args.emailId) {
          await ctx.db.patch(email._id, { isPrimary: false })
        }
      }
    }

    const { emailId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    )

    await ctx.db.patch(emailId, filteredUpdates)
    return emailId
  },
})

// Delete email
export const deleteEmail = mutation({
  args: { emailId: v.id('contactEmails') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const emailRecord = await ctx.db.get(args.emailId)
    if (!emailRecord) {
      throw new Error('Email not found')
    }

    const contact = await ctx.db.get(emailRecord.contactId)
    if (!contact || contact.ownerId !== userId) {
      throw new Error('Only the owner can delete emails')
    }

    await ctx.db.delete(args.emailId)
    return args.emailId
  },
})

// Set primary email
export const setPrimaryEmail = mutation({
  args: {
    contactId: v.id('contacts'),
    emailId: v.id('contactEmails'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact || contact.ownerId !== userId) {
      throw new Error('Only the owner can change primary email')
    }

    const emails = await ctx.db
      .query('contactEmails')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()

    for (const email of emails) {
      await ctx.db.patch(email._id, {
        isPrimary: email._id === args.emailId,
      })
    }

    return args.emailId
  },
})
