import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

// Reusable validators
const contactType = v.optional(v.union(
  v.literal('school'),
  v.literal('vendor'),
  v.literal('business_partner'),
  v.literal('logistics')
))
const organizationType = v.optional(v.union(
  v.literal('school'),
  v.literal('vendor'),
  v.literal('business_partner'),
  v.literal('logistics')
))
const visibility = v.union(v.literal('public'), v.literal('private'))
const leadStatus = v.union(
  v.literal('open'),
  v.literal('won'),
  v.literal('lost')
)
const userRole = v.union(
  v.literal('admin'),
  v.literal('sales'),
  v.literal('logistics'),
  v.literal('accounting'),
  v.literal('marketing'),
  v.literal('support')
)
const projectStatus = v.union(
  v.literal('draft'),
  v.literal('active'),
  v.literal('completed'),
  v.literal('cancelled')
)
const productType = v.union(
  v.literal('physical'),
  v.literal('digital')
)

export default defineSchema({
  // Company users synced from Clerk
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    role: userRole,
    isActive: v.boolean(),
  })
    .index('by_clerk_id', ['clerkId'])
    .index('by_email', ['email']),

  // Contacts - potential customers (teachers, school admins, vendors, etc.)
  contacts: defineTable({
    firstName: v.string(),
    lastName: v.string(),
    type: contactType,
    role: v.optional(v.string()), // teacher, admin, sales manager, etc.
    phone: v.optional(v.string()),
    notes: v.optional(v.string()),
    organizationId: v.optional(v.id('organizations')),
    ownerId: v.id('users'),
    visibility: visibility,
  })
    .index('by_owner', ['ownerId'])
    .index('by_organization', ['organizationId'])
    .index('by_visibility', ['visibility'])
    .index('by_type', ['type']),

  // Contact emails - one-to-many relationship with contacts
  contactEmails: defineTable({
    contactId: v.id('contacts'),
    email: v.string(),
    isPrimary: v.boolean(),
    label: v.optional(v.string()), // work, personal, etc.
  })
    .index('by_contact', ['contactId'])
    .index('by_email', ['email']),

  // Organizations - schools, vendors, business partners, logistics
  organizations: defineTable({
    name: v.string(),
    type: organizationType,
    website: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zipCode: v.optional(v.string()),
    country: v.optional(v.string()),
    notes: v.optional(v.string()),
    ownerId: v.id('users'),
    visibility: visibility,
  })
    .index('by_owner', ['ownerId'])
    .index('by_visibility', ['visibility'])
    .index('by_type', ['type'])
    .index('by_name', ['name']),

  // Contact sharing - allows private contacts to be shared with specific users
  contactShares: defineTable({
    contactId: v.id('contacts'),
    sharedWithUserId: v.id('users'),
    sharedByUserId: v.id('users'),
  })
    .index('by_contact', ['contactId'])
    .index('by_shared_with', ['sharedWithUserId'])
    .index('by_contact_and_user', ['contactId', 'sharedWithUserId']),

  // Organization sharing - allows private organizations to be shared with specific users
  organizationShares: defineTable({
    organizationId: v.id('organizations'),
    sharedWithUserId: v.id('users'),
    sharedByUserId: v.id('users'),
  })
    .index('by_organization', ['organizationId'])
    .index('by_shared_with', ['sharedWithUserId'])
    .index('by_organization_and_user', ['organizationId', 'sharedWithUserId']),

  // Funnel stages - customizable per user
  funnelStages: defineTable({
    name: v.string(),
    order: v.number(),
    color: v.string(), // hex color for the stage
    ownerId: v.id('users'),
    isDefault: v.boolean(), // marks system default stages
  })
    .index('by_owner', ['ownerId'])
    .index('by_owner_and_order', ['ownerId', 'order']),

  // Leads - sales opportunities linking contacts to funnel stages
  leads: defineTable({
    title: v.string(),
    contactId: v.id('contacts'),
    stageId: v.id('funnelStages'),
    ownerId: v.id('users'),
    expectedValue: v.optional(v.number()),
    expectedCloseDate: v.optional(v.string()), // ISO date string
    probability: v.optional(v.number()), // 0-100
    notes: v.optional(v.string()),
    status: leadStatus,
  })
    .index('by_owner', ['ownerId'])
    .index('by_contact', ['contactId'])
    .index('by_stage', ['stageId'])
    .index('by_status', ['status'])
    .index('by_owner_and_status', ['ownerId', 'status']),

  // Procurement Projects - procurement projects for organizations
  procurementProjects: defineTable({
    name: v.string(),
    organizationId: v.id('organizations'),
    ownerId: v.id('users'),
    status: projectStatus,
    notes: v.optional(v.string()),
    expectedDeliveryDate: v.optional(v.string()), // ISO date string
  })
    .index('by_organization', ['organizationId'])
    .index('by_owner', ['ownerId'])
    .index('by_status', ['status']),

  // Products - organization-level product catalog (avoids redundancy across projects)
  products: defineTable({
    organizationId: v.id('organizations'),
    type: v.optional(productType), // physical or digital
    name: v.string(),
    sku: v.optional(v.string()),
    description: v.optional(v.string()),
    weight: v.optional(v.number()), // kg
    length: v.optional(v.number()), // cm
    width: v.optional(v.number()), // cm
    height: v.optional(v.number()), // cm
  })
    .index('by_organization', ['organizationId'])
    .index('by_organization_and_sku', ['organizationId', 'sku']),

  // Project Product Line Items - links products to projects with project-specific pricing
  projectProductLineItems: defineTable({
    projectId: v.id('procurementProjects'),
    productId: v.id('products'),
    quantity: v.number(),
    unitCost: v.number(), // in original currency
    currency: v.string(), // USD, GBP, EUR, etc.
    exchangeRateId: v.optional(v.id('exchangeRates')), // rate used for JPY conversion
    unitCostJPY: v.number(), // calculated cost in JPY
    weight: v.optional(v.number()), // override from product (kg)
    length: v.optional(v.number()), // override from product (cm)
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    volumetricWeight: v.optional(v.number()), // calculated
    shippingCost: v.number(), // calculated shipping cost in JPY
    totalCost: v.number(), // unitCostJPY * quantity + shippingCost
    sellingPrice: v.optional(v.number()),
    margin: v.optional(v.number()), // calculated margin percentage
    expectedMargin: v.optional(v.number()), // target margin percentage
    notes: v.optional(v.string()),
  })
    .index('by_project', ['projectId'])
    .index('by_product', ['productId']),

  // Exchange Rates - currency exchange rates to JPY (projectId null = global)
  exchangeRates: defineTable({
    projectId: v.optional(v.id('procurementProjects')),
    fromCurrency: v.string(), // USD, GBP, EUR, etc.
    toCurrency: v.string(), // always JPY
    rate: v.number(), // conversion rate
    effectiveDate: v.string(), // ISO date string
    isActive: v.boolean(),
  })
    .index('by_currency', ['fromCurrency'])
    .index('by_active', ['isActive'])
    .index('by_currency_and_date', ['fromCurrency', 'effectiveDate'])
    .index('by_project', ['projectId'])
    .index('by_project_and_currency', ['projectId', 'fromCurrency']),

  // Shipping Rates - shipping rate configuration
  shippingRates: defineTable({
    name: v.string(),
    ratePerKg: v.number(), // JPY per kg
    ratePerVolumetricKg: v.number(), // JPY per volumetric kg
    minCharge: v.number(), // minimum shipping charge in JPY
    isActive: v.boolean(),
  })
    .index('by_active', ['isActive']),
})
