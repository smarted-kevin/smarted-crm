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

// Helper: Calculate volumetric weight (length × width × height / 5000)
function calculateVolumetricWeight(
  length: number,
  width: number,
  height: number
): number {
  return (length * width * height) / 5000
}

// Helper: Get active exchange rate for a currency (global rates only)
async function getActiveExchangeRate(
  ctx: any,
  currency: string
): Promise<number | null> {
  const allRates = await ctx.db
    .query('exchangeRates')
    .withIndex('by_currency', (q: any) => q.eq('fromCurrency', currency))
    .filter((q: any) => q.eq(q.field('isActive'), true))
    .collect()

  const rates = allRates.filter((r: any) => r.projectId === undefined)

  if (rates.length === 0) {
    return null
  }

  // Get most recent rate
  const sortedRates = rates.sort(
    (a: any, b: any) =>
      new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime()
  )

  return sortedRates[0].rate
}

// Helper: Convert amount to JPY (uses exchangeRateId when provided, else global rate)
async function convertToJPY(
  ctx: any,
  amount: number,
  currency: string,
  exchangeRateId?: Id<'exchangeRates'>
): Promise<number> {
  if (currency === 'JPY') {
    return amount
  }

  if (exchangeRateId) {
    const rateDoc = await ctx.db.get(exchangeRateId)
    if (!rateDoc) {
      throw new Error('Exchange rate not found')
    }
    if (rateDoc.fromCurrency !== currency) {
      throw new Error(
        `Exchange rate currency ${rateDoc.fromCurrency} does not match product currency ${currency}`
      )
    }
    return amount * rateDoc.rate
  }

  const rate = await getActiveExchangeRate(ctx, currency)
  if (!rate) {
    throw new Error(`No exchange rate found for ${currency}`)
  }

  return amount * rate
}

// Helper: Calculate shipping cost
async function calculateShippingCost(
  ctx: any,
  weight: number | undefined,
  volumetricWeight: number | undefined
): Promise<number> {
  const shippingRates = await ctx.db
    .query('shippingRates')
    .withIndex('by_active', (q: any) => q.eq('isActive', true))
    .first()

  if (!shippingRates) {
    // Default rates if none configured
    const defaultRatePerKg = 500 // JPY per kg
    const defaultMinCharge = 1000 // JPY

    const chargeableWeight = Math.max(
      weight || 0,
      volumetricWeight || 0
    )

    return Math.max(chargeableWeight * defaultRatePerKg, defaultMinCharge)
  }

  const chargeableWeight = Math.max(
    weight || 0,
    volumetricWeight || 0
  )

  const cost = Math.max(
    chargeableWeight * shippingRates.ratePerKg,
    shippingRates.minCharge
  )

  return cost
}

// Helper: Calculate margin percentage
function calculateMargin(cost: number, sellingPrice: number): number {
  if (sellingPrice === 0) {
    return 0
  }
  return ((sellingPrice - cost) / sellingPrice) * 100
}

// Helper: Calculate selling price to achieve target margin
function adjustPriceForMargin(cost: number, expectedMargin: number): number {
  if (expectedMargin >= 100) {
    throw new Error('Margin cannot be 100% or higher')
  }
  return cost / (1 - expectedMargin / 100)
}

// List all procurement projects (optionally filtered by organization)
export const listProjects = query({
  args: {
    organizationId: v.optional(v.id('organizations')),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q: any) => q.eq('clerkId', identity.subject))
      .unique()

    if (!user) {
      return []
    }

    let projects
    if (args.organizationId) {
      projects = await ctx.db
        .query('procurementProjects')
        .withIndex('by_organization', (q: any) =>
          q.eq('organizationId', args.organizationId)
        )
        .collect()
    } else {
      // Get all projects owned by the user
      projects = await ctx.db
        .query('procurementProjects')
        .withIndex('by_owner', (q: any) => q.eq('ownerId', user._id))
        .collect()
    }

    // Get product counts and totals for each project
    const projectsWithDetails = await Promise.all(
      projects.map(async (project) => {
        const products = await ctx.db
          .query('procurementProducts')
          .withIndex('by_project', (q: any) => q.eq('projectId', project._id))
          .collect()

        const totalCost = products.reduce(
          (sum, p) => sum + p.totalCost,
          0
        )
        const totalShipping = products.reduce(
          (sum, p) => sum + p.shippingCost,
          0
        )

        // Get organization name
        const organization = await ctx.db.get(project.organizationId)

        return {
          ...project,
          productCount: products.length,
          totalCost,
          totalShipping,
          organization: organization
            ? { _id: organization._id, name: organization.name }
            : null,
        }
      })
    )

    return projectsWithDetails
  },
})

// Get single project with products
export const getProject = query({
  args: {
    projectId: v.id('procurementProjects'),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return null
    }

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      return null
    }

    const products = await ctx.db
      .query('procurementProducts')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    const totalCost = products.reduce((sum: number, p: any) => sum + p.totalCost, 0)
    const totalShipping = products.reduce((sum: number, p: any) => sum + p.shippingCost, 0)
    const totalSellingPrice = products.reduce(
      (sum: number, p: any) => sum + (p.sellingPrice || 0) * p.quantity,
      0 as number
    )
    const averageMargin =
      products.length > 0
        ? products.reduce((sum: number, p: any) => sum + (p.margin || 0), 0) /
          products.length
        : 0

    return {
      ...project,
      products,
      summary: {
        totalCost,
        totalShipping,
        totalSellingPrice,
        averageMargin,
        productCount: products.length,
      },
    }
  },
})

// Get active global exchange rates (for settings page)
export const getExchangeRates = query({
  args: {},
  handler: async (ctx) => {
    const allRates = await ctx.db
      .query('exchangeRates')
      .withIndex('by_active', (q: any) => q.eq('isActive', true))
      .collect()

    const rates = allRates.filter((r: any) => r.projectId === undefined)

    // Group by currency and get most recent for each
    const currencyMap = new Map<string, any>()
    for (const rate of rates) {
      const existing = currencyMap.get(rate.fromCurrency)
      if (
        !existing ||
        new Date(rate.effectiveDate) > new Date(existing.effectiveDate)
      ) {
        currencyMap.set(rate.fromCurrency, rate)
      }
    }

    return Array.from(currencyMap.values())
  },
})

// Get exchange rates for a project (all rates for dropdown selection)
export const getExchangeRatesForProject = query({
  args: {
    projectId: v.id('procurementProjects'),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) {
      return []
    }

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      return []
    }

    const rates = await ctx.db
      .query('exchangeRates')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    // Sort by currency, then by effective date descending
    return rates.sort((a: any, b: any) => {
      if (a.fromCurrency !== b.fromCurrency) {
        return a.fromCurrency.localeCompare(b.fromCurrency)
      }
      return (
        new Date(b.effectiveDate).getTime() -
        new Date(a.effectiveDate).getTime()
      )
    })
  },
})

// Get active shipping rates
export const getShippingRates = query({
  args: {},
  handler: async (ctx) => {
    const rates = await ctx.db
      .query('shippingRates')
      .withIndex('by_active', (q: any) => q.eq('isActive', true))
      .collect()

    return rates
  },
})

// Create new procurement project
export const createProject = mutation({
  args: {
    name: v.string(),
    organizationId: v.id('organizations'),
    status: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('active'),
        v.literal('completed'),
        v.literal('cancelled')
      )
    ),
    notes: v.optional(v.string()),
    expectedDeliveryDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    return await ctx.db.insert('procurementProjects', {
      name: args.name,
      organizationId: args.organizationId,
      ownerId: userId,
      status: args.status || 'draft',
      notes: args.notes,
      expectedDeliveryDate: args.expectedDeliveryDate,
    })
  },
})

// Update project
export const updateProject = mutation({
  args: {
    projectId: v.id('procurementProjects'),
    name: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('active'),
        v.literal('completed'),
        v.literal('cancelled')
      )
    ),
    notes: v.optional(v.string()),
    expectedDeliveryDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can edit this project')
    }

    const { projectId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]: [string, any]) => v !== undefined)
    )

    await ctx.db.patch(projectId, filteredUpdates)
    return projectId
  },
})

// Delete project
export const deleteProject = mutation({
  args: {
    projectId: v.id('procurementProjects'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can delete this project')
    }

    // Delete all products
    const products = await ctx.db
      .query('procurementProducts')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    for (const product of products) {
      await ctx.db.delete(product._id)
    }

    await ctx.db.delete(args.projectId)
    return args.projectId
  },
})

// Add product to project
export const addProduct = mutation({
  args: {
    projectId: v.id('procurementProjects'),
    name: v.string(),
    sku: v.optional(v.string()),
    description: v.optional(v.string()),
    quantity: v.number(),
    unitCost: v.number(),
    currency: v.string(),
    exchangeRateId: v.optional(v.id('exchangeRates')), // required when currency !== 'JPY'
    weight: v.optional(v.number()),
    length: v.optional(v.number()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    expectedMargin: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can add products to this project')
    }

    if (args.currency !== 'JPY' && !args.exchangeRateId) {
      throw new Error(
        'Exchange rate is required when product currency is not JPY'
      )
    }

    // Calculate unit cost in JPY
    const unitCostJPY = await convertToJPY(
      ctx,
      args.unitCost,
      args.currency,
      args.exchangeRateId
    )

    // Calculate volumetric weight if dimensions provided
    let volumetricWeight: number | undefined
    if (args.length && args.width && args.height) {
      volumetricWeight = calculateVolumetricWeight(
        args.length,
        args.width,
        args.height
      )
    }

    // Calculate shipping cost
    const shippingCost = await calculateShippingCost(
      ctx,
      args.weight,
      volumetricWeight
    )

    // Calculate total cost
    const totalCost = unitCostJPY * args.quantity + shippingCost

    // Calculate selling price if expected margin provided
    let sellingPrice: number | undefined
    let margin: number | undefined
    if (args.expectedMargin !== undefined) {
      sellingPrice = adjustPriceForMargin(totalCost, args.expectedMargin)
      margin = calculateMargin(totalCost, sellingPrice)
    }

    return await ctx.db.insert('procurementProducts', {
      projectId: args.projectId,
      name: args.name,
      sku: args.sku,
      description: args.description,
      quantity: args.quantity,
      unitCost: args.unitCost,
      currency: args.currency,
      exchangeRateId: args.exchangeRateId,
      unitCostJPY,
      weight: args.weight,
      length: args.length,
      width: args.width,
      height: args.height,
      volumetricWeight,
      shippingCost,
      totalCost,
      sellingPrice,
      margin,
      expectedMargin: args.expectedMargin,
      notes: args.notes,
    })
  },
})

// Update product
export const updateProduct = mutation({
  args: {
    productId: v.id('procurementProducts'),
    name: v.optional(v.string()),
    sku: v.optional(v.string()),
    description: v.optional(v.string()),
    quantity: v.optional(v.number()),
    unitCost: v.optional(v.number()),
    currency: v.optional(v.string()),
    exchangeRateId: v.optional(v.id('exchangeRates')),
    weight: v.optional(v.number()),
    length: v.optional(v.number()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    sellingPrice: v.optional(v.number()),
    expectedMargin: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const product = await ctx.db.get(args.productId)
    if (!product) {
      throw new Error('Product not found')
    }

    const project = await ctx.db.get(product.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can edit products in this project')
    }

    // Recalculate if cost-related fields changed
    const needsRecalculation =
      args.unitCost !== undefined ||
      args.currency !== undefined ||
      args.exchangeRateId !== undefined ||
      args.quantity !== undefined ||
      args.weight !== undefined ||
      args.length !== undefined ||
      args.width !== undefined ||
      args.height !== undefined

    let unitCostJPY = product.unitCostJPY
    let shippingCost = product.shippingCost
    let totalCost = product.totalCost
    let volumetricWeight = product.volumetricWeight
    let margin = product.margin
    let sellingPrice = args.sellingPrice ?? product.sellingPrice

    if (needsRecalculation) {
      const finalUnitCost = args.unitCost ?? product.unitCost
      const finalCurrency = args.currency ?? product.currency
      const finalExchangeRateId =
        args.exchangeRateId ?? product.exchangeRateId
      const finalQuantity = args.quantity ?? product.quantity
      const finalWeight = args.weight ?? product.weight
      const finalLength = args.length ?? product.length
      const finalWidth = args.width ?? product.width
      const finalHeight = args.height ?? product.height

      if (finalCurrency !== 'JPY' && !finalExchangeRateId) {
        throw new Error(
          'Exchange rate is required when product currency is not JPY'
        )
      }

      // Recalculate unit cost in JPY
      unitCostJPY = await convertToJPY(
        ctx,
        finalUnitCost,
        finalCurrency,
        finalExchangeRateId
      )

      // Recalculate volumetric weight
      if (finalLength && finalWidth && finalHeight) {
        volumetricWeight = calculateVolumetricWeight(
          finalLength,
          finalWidth,
          finalHeight
        )
      }

      // Recalculate shipping
      shippingCost = await calculateShippingCost(ctx, finalWeight, volumetricWeight)

      // Recalculate total cost
      totalCost = unitCostJPY * finalQuantity + shippingCost

      // Recalculate selling price and margin
      if (args.expectedMargin !== undefined) {
        sellingPrice = adjustPriceForMargin(totalCost, args.expectedMargin)
        margin = calculateMargin(totalCost, sellingPrice)
      } else if (sellingPrice !== undefined) {
        margin = calculateMargin(totalCost, sellingPrice)
      }
    } else if (args.sellingPrice !== undefined) {
      // Only selling price changed
      margin = calculateMargin(totalCost, args.sellingPrice)
    }

    const { productId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]: [string, any]) => v !== undefined)
    )

    const patchData: Record<string, any> = {
      ...filteredUpdates,
      unitCostJPY,
      shippingCost,
      totalCost,
      volumetricWeight,
      margin,
      sellingPrice,
    }
    if (needsRecalculation) {
      const finalCurrency = args.currency ?? product.currency
      patchData.exchangeRateId =
        finalCurrency === 'JPY'
          ? undefined
          : args.exchangeRateId ?? product.exchangeRateId
    } else if (args.exchangeRateId !== undefined) {
      patchData.exchangeRateId = args.exchangeRateId
    }

    await ctx.db.patch(args.productId, patchData)

    return args.productId
  },
})

// Remove product
export const removeProduct = mutation({
  args: {
    productId: v.id('procurementProducts'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const product = await ctx.db.get(args.productId)
    if (!product) {
      throw new Error('Product not found')
    }

    const project = await ctx.db.get(product.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can remove products from this project')
    }

    await ctx.db.delete(args.productId)
    return args.productId
  },
})

// Import products from CSV
export const importProductsFromCSV = mutation({
  args: {
    projectId: v.id('procurementProjects'),
    products: v.array(
      v.object({
        name: v.string(),
        sku: v.optional(v.string()),
        description: v.optional(v.string()),
        quantity: v.number(),
        unitCost: v.number(),
        currency: v.string(),
        weight: v.optional(v.number()),
        length: v.optional(v.number()),
        width: v.optional(v.number()),
        height: v.optional(v.number()),
        expectedMargin: v.optional(v.number()),
        notes: v.optional(v.string()),
      })
    ),
    exchangeRateByCurrency: v.optional(
      v.array(
        v.object({
          currency: v.string(),
          exchangeRateId: v.id('exchangeRates'),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can import products to this project')
    }

    const productIds = []
    const rateMap: Record<string, Id<'exchangeRates'>> = {}
    for (const item of args.exchangeRateByCurrency ?? []) {
      rateMap[item.currency] = item.exchangeRateId
    }

    for (const productData of args.products) {
      const exchangeRateId =
        productData.currency === 'JPY'
          ? undefined
          : rateMap[productData.currency]

      if (productData.currency !== 'JPY' && !exchangeRateId) {
        throw new Error(
          `No exchange rate configured for currency ${productData.currency}. Please add exchange rates to the project first.`
        )
      }

      // Calculate unit cost in JPY
      const unitCostJPY = await convertToJPY(
        ctx,
        productData.unitCost,
        productData.currency,
        exchangeRateId
      )

      // Calculate volumetric weight if dimensions provided
      let volumetricWeight: number | undefined
      if (
        productData.length &&
        productData.width &&
        productData.height
      ) {
        volumetricWeight = calculateVolumetricWeight(
          productData.length,
          productData.width,
          productData.height
        )
      }

      // Calculate shipping cost
      const shippingCost = await calculateShippingCost(
        ctx,
        productData.weight,
        volumetricWeight
      )

      // Calculate total cost
      const totalCost = unitCostJPY * productData.quantity + shippingCost

      // Calculate selling price if expected margin provided
      let sellingPrice: number | undefined
      let margin: number | undefined
      if (productData.expectedMargin !== undefined) {
        sellingPrice = adjustPriceForMargin(
          totalCost,
          productData.expectedMargin
        )
        margin = calculateMargin(totalCost, sellingPrice)
      }

      const productId = await ctx.db.insert('procurementProducts', {
        projectId: args.projectId,
        name: productData.name,
        sku: productData.sku,
        description: productData.description,
        quantity: productData.quantity,
        unitCost: productData.unitCost,
        currency: productData.currency,
        exchangeRateId,
        unitCostJPY,
        weight: productData.weight,
        length: productData.length,
        width: productData.width,
        height: productData.height,
        volumetricWeight,
        shippingCost,
        totalCost,
        sellingPrice,
        margin,
        expectedMargin: productData.expectedMargin,
        notes: productData.notes,
      })

      productIds.push(productId)
    }

    return productIds
  },
})

// Update exchange rate (global only - for settings page)
export const updateExchangeRate = mutation({
  args: {
    fromCurrency: v.string(),
    rate: v.number(),
    effectiveDate: v.string(), // ISO date string
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await getCurrentUserId(ctx)

    // Check if global rate already exists for this currency and date
    const allRates = await ctx.db
      .query('exchangeRates')
      .withIndex('by_currency_and_date', (q: any) =>
        q
          .eq('fromCurrency', args.fromCurrency)
          .eq('effectiveDate', args.effectiveDate)
      )
      .collect()

    const existing = allRates.find((r: any) => r.projectId === undefined)
    if (existing) {
      await ctx.db.patch(existing._id, {
        rate: args.rate,
        isActive: args.isActive,
      })
      return existing._id
    }

    return await ctx.db.insert('exchangeRates', {
      fromCurrency: args.fromCurrency,
      toCurrency: 'JPY',
      rate: args.rate,
      effectiveDate: args.effectiveDate,
      isActive: args.isActive,
    })
  },
})

// Add exchange rate to project
export const addExchangeRateToProject = mutation({
  args: {
    projectId: v.id('procurementProjects'),
    fromCurrency: v.string(),
    rate: v.number(),
    effectiveDate: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }
    if (project.ownerId !== userId) {
      throw new Error('Only the owner can add exchange rates to this project')
    }

    if (args.rate <= 0) {
      throw new Error('Rate must be greater than 0')
    }

    return await ctx.db.insert('exchangeRates', {
      projectId: args.projectId,
      fromCurrency: args.fromCurrency,
      toCurrency: 'JPY',
      rate: args.rate,
      effectiveDate: args.effectiveDate,
      isActive: true,
    })
  },
})

// Update project exchange rate
export const updateProjectExchangeRate = mutation({
  args: {
    exchangeRateId: v.id('exchangeRates'),
    rate: v.optional(v.number()),
    effectiveDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const rateDoc = await ctx.db.get(args.exchangeRateId)
    if (!rateDoc || !rateDoc.projectId) {
      throw new Error('Exchange rate not found or not a project rate')
    }

    const project = await ctx.db.get(rateDoc.projectId)
    if (!project || project.ownerId !== userId) {
      throw new Error('Only the owner can update this exchange rate')
    }

    const updates: Record<string, any> = {}
    if (args.rate !== undefined) {
      if (args.rate <= 0) throw new Error('Rate must be greater than 0')
      updates.rate = args.rate
    }
    if (args.effectiveDate !== undefined) {
      updates.effectiveDate = args.effectiveDate
    }

    if (Object.keys(updates).length > 0) {
      await ctx.db.patch(args.exchangeRateId, updates)
    }
    return args.exchangeRateId
  },
})

// Remove project exchange rate
export const removeProjectExchangeRate = mutation({
  args: {
    exchangeRateId: v.id('exchangeRates'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const rateDoc = await ctx.db.get(args.exchangeRateId)
    if (!rateDoc || !rateDoc.projectId) {
      throw new Error('Exchange rate not found or not a project rate')
    }

    const project = await ctx.db.get(rateDoc.projectId)
    if (!project || project.ownerId !== userId) {
      throw new Error('Only the owner can remove this exchange rate')
    }

    await ctx.db.delete(args.exchangeRateId)
    return args.exchangeRateId
  },
})

// Recalculate project totals
export const recalculateProjectTotals = mutation({
  args: {
    projectId: v.id('procurementProjects'),
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const project = await ctx.db.get(args.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can recalculate totals for this project')
    }

    const products = await ctx.db
      .query('procurementProducts')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    for (const product of products) {
      // Recalculate unit cost in JPY (use product's exchangeRateId when present)
      const unitCostJPY = await convertToJPY(
        ctx,
        product.unitCost,
        product.currency,
        product.exchangeRateId
      )

      // Recalculate volumetric weight
      let volumetricWeight: number | undefined
      if (product.length && product.width && product.height) {
        volumetricWeight = calculateVolumetricWeight(
          product.length,
          product.width,
          product.height
        )
      }

      // Recalculate shipping
      const shippingCost = await calculateShippingCost(
        ctx,
        product.weight,
        volumetricWeight
      )

      // Recalculate total cost
      const totalCost = unitCostJPY * product.quantity + shippingCost

      // Recalculate selling price and margin if expected margin set
      let sellingPrice = product.sellingPrice
      let margin = product.margin
      if (product.expectedMargin !== undefined) {
        sellingPrice = adjustPriceForMargin(totalCost, product.expectedMargin)
        margin = calculateMargin(totalCost, sellingPrice)
      } else if (sellingPrice !== undefined) {
        margin = calculateMargin(totalCost, sellingPrice)
      }

      await ctx.db.patch(product._id, {
        unitCostJPY,
        shippingCost,
        totalCost,
        volumetricWeight,
        margin,
        sellingPrice,
      })
    }

    return args.projectId
  },
})
