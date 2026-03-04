import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import type { Id } from './_generated/dataModel'

const contactTypeFilter = v.optional(v.union(
  v.literal('school'),  
  v.literal('vendor'),
  v.literal('business_partner'),
  v.literal('logistics')
))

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

// List contacts visible to current user
export const listContacts = query({
  args: {
    type: v.optional(contactTypeFilter),
    search: v.optional(v.string()),
    organizationId: v.optional(v.id('organizations')),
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

    // Get all contacts
    let contacts = await ctx.db.query('contacts').collect()

    // Filter by type if specified
    if (args.type) {
      contacts = contacts.filter((c) => c.type === args.type)
    }

    // Filter by organization if specified
    if (args.organizationId) {
      contacts = contacts.filter(
        (c) => c.organizationId?.toString() === args.organizationId?.toString()
      )
    }

    // Get contacts shared with user
    const shares = await ctx.db
      .query('contactShares')
      .withIndex('by_shared_with', (q) => q.eq('sharedWithUserId', user._id))
      .collect()
    const sharedContactIds = new Set(shares.map((s) => s.contactId.toString()))

    // Filter by visibility
    contacts = contacts.filter(
      (c) =>
        c.visibility === 'public' ||
        c.ownerId === user._id ||
        sharedContactIds.has(c._id.toString())
    )

    // Simple search filter
    if (args.search) {
      const searchLower = args.search.toLowerCase()
      contacts = contacts.filter(
        (c) =>
          c.firstName.toLowerCase().includes(searchLower) ||
          c.lastName.toLowerCase().includes(searchLower) ||
          c.role?.toLowerCase().includes(searchLower)
      )
    }

    // Fetch organization names and primary emails
    const contactsWithDetails = await Promise.all(
      contacts.map(async (contact) => {
        const organization = contact.organizationId
          ? await ctx.db.get(contact.organizationId)
          : null

        const emails = await ctx.db
          .query('contactEmails')
          .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
          .collect()

        const primaryEmail = emails.find((e) => e.isPrimary)?.email || emails[0]?.email

        return {
          ...contact,
          organizationName: organization?.name,
          primaryEmail,
          emailCount: emails.length,
        }
      })
    )

    return contactsWithDetails
  },
})

// Get single contact by ID
export const getContact = query({
  args: { contactId: v.id('contacts') },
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

    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      return null
    }

    // Check visibility
    if (contact.visibility === 'private' && contact.ownerId !== user._id) {
      const share = await ctx.db
        .query('contactShares')
        .withIndex('by_contact_and_user', (q) =>
          q.eq('contactId', contact._id).eq('sharedWithUserId', user._id)
        )
        .unique()

      if (!share) {
        return null
      }
    }

    // Get organization
    const organization = contact.organizationId
      ? await ctx.db.get(contact.organizationId)
      : null

    // Get emails
    const emails = await ctx.db
      .query('contactEmails')
      .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
      .collect()

    // Get owner
    const owner = await ctx.db.get(contact.ownerId)

    // Get leads for this contact
    const leads = await ctx.db
      .query('leads')
      .withIndex('by_contact', (q) => q.eq('contactId', contact._id))
      .collect()

    return {
      ...contact,
      organization,
      emails,
      owner,
      leads,
    }
  },
})

// Create new contact
export const createContact = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    type: contactTypeFilter,
    role: v.optional(v.string()),
    phone: v.optional(v.string()),
    notes: v.optional(v.string()),
    organizationId: v.optional(v.id('organizations')),
    visibility: v.union(v.literal('public'), v.literal('private')),
    emails: v.optional(
      v.array(
        v.object({
          email: v.string(),
          isPrimary: v.boolean(),
          label: v.optional(v.string()),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const { emails, ...contactData } = args

    const contactId = await ctx.db.insert('contacts', {
      ...contactData,
      ownerId: userId,
    })

    // Add emails if provided
    if (emails && emails.length > 0) {
      for (const emailData of emails) {
        await ctx.db.insert('contactEmails', {
          contactId,
          ...emailData,
        })
      }
    }

    return contactId
  },
})

// Import contacts from CSV
export const importContactsFromCSV = mutation({
  args: {
    contacts: v.array(
      v.object({
        firstName: v.string(),
        lastName: v.string(),
        type: contactTypeFilter,
        role: v.optional(v.string()),
        phone: v.optional(v.string()),
        notes: v.optional(v.string()),
        organizationId: v.optional(v.id('organizations')),
        visibility: v.optional(v.union(v.literal('public'), v.literal('private'))),
        emails: v.optional(
          v.array(
            v.object({
              email: v.string(),
              isPrimary: v.boolean(),
              label: v.optional(v.string()),
            })
          )
        ),
      })
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contactIds: Id<'contacts'>[] = []

    for (const contactData of args.contacts) {
      const contactId = await ctx.db.insert('contacts', {
        firstName: contactData.firstName,
        lastName: contactData.lastName,
        type: contactData.type,
        role: contactData.role,
        phone: contactData.phone,
        notes: contactData.notes,
        organizationId: contactData.organizationId,
        ownerId: userId,
        visibility: contactData.visibility ?? 'public',
      })

      if (contactData.emails && contactData.emails.length > 0) {
        for (const emailData of contactData.emails) {
          await ctx.db.insert('contactEmails', {
            contactId,
            ...emailData,
          })
        }
      }

      contactIds.push(contactId)
    }

    return contactIds
  },
})

// Update contact
export const updateContact = mutation({
  args: {
    contactId: v.id('contacts'),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    type: v.optional(contactTypeFilter),
    role: v.optional(v.string()),
    phone: v.optional(v.string()),
    notes: v.optional(v.string()),
    organizationId: v.optional(v.id('organizations')),
    visibility: v.optional(v.union(v.literal('public'), v.literal('private'))),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      throw new Error('Contact not found')
    }

    if (contact.ownerId !== userId) {
      throw new Error('Only the owner can edit this contact')
    }

    const { contactId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, val]: [string, unknown]) => val !== undefined)
    )

    await ctx.db.patch(contactId, filteredUpdates)
    return contactId
  },
})

// Delete contact
export const deleteContact = mutation({
  args: { contactId: v.id('contacts') },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const contact = await ctx.db.get(args.contactId)
    if (!contact) {
      throw new Error('Contact not found')
    }

    if (contact.ownerId !== userId) {
      throw new Error('Only the owner can delete this contact')
    }

    // Delete associated emails
    const emails = await ctx.db
      .query('contactEmails')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()

    for (const email of emails) {
      await ctx.db.delete(email._id)
    }

    // Delete associated shares
    const shares = await ctx.db
      .query('contactShares')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()

    for (const share of shares) {
      await ctx.db.delete(share._id)
    }

    // Delete associated leads
    const leads = await ctx.db
      .query('leads')
      .withIndex('by_contact', (q) => q.eq('contactId', args.contactId))
      .collect()

    for (const lead of leads) {
      await ctx.db.delete(lead._id)
    }

    await ctx.db.delete(args.contactId)
    return args.contactId
  },
})

// Get contacts by organization
export const getContactsByOrganization = query({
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

    const contacts = await ctx.db
      .query('contacts')
      .withIndex('by_organization', (q) =>
        q.eq('organizationId', args.organizationId)
      )
      .collect()

    // Get shares for this user
    const shares = await ctx.db
      .query('contactShares')
      .withIndex('by_shared_with', (q) => q.eq('sharedWithUserId', user._id))
      .collect()
    const sharedContactIds = new Set(shares.map((s) => s.contactId.toString()))

    // Filter by visibility
    return contacts.filter(
      (c) =>
        c.visibility === 'public' ||
        c.ownerId === user._id ||
        sharedContactIds.has(c._id.toString())
    )
  },
})
