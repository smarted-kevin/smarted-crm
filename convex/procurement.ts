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
        const lineItems = await ctx.db
          .query('projectProductLineItems')
          .withIndex('by_project', (q: any) => q.eq('projectId', project._id))
          .collect()

        const totalCost = lineItems.reduce(
          (sum, p) => sum + p.totalCost,
          0
        )
        const totalShipping = lineItems.reduce(
          (sum, p) => sum + p.shippingCost,
          0
        )

        // Get organization name
        const organization = await ctx.db.get(project.organizationId)

        return {
          ...project,
          productCount: lineItems.length,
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

    const lineItems = await ctx.db
      .query('projectProductLineItems')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    // Join with products for name, sku, description
    const products = await Promise.all(
      lineItems.map(async (item) => {
        const product = await ctx.db.get(item.productId)
        return {
          _id: item._id,
          productId: item.productId,
          type: product?.type ?? 'physical',
          name: product?.name ?? item._id,
          sku: product?.sku,
          description: product?.description,
          quantity: item.quantity,
          unitCost: item.unitCost,
          currency: item.currency,
          exchangeRateId: item.exchangeRateId,
          unitCostJPY: item.unitCostJPY,
          weight: item.weight ?? product?.weight,
          length: item.length ?? product?.length,
          width: item.width ?? product?.width,
          height: item.height ?? product?.height,
          volumetricWeight: item.volumetricWeight,
          shippingCost: item.shippingCost,
          totalCost: item.totalCost,
          sellingPrice: item.sellingPrice,
          margin: item.margin,
          expectedMargin: item.expectedMargin,
          notes: item.notes,
        }
      })
    )

    const totalCost = lineItems.reduce((sum: number, p: any) => sum + p.totalCost, 0)
    const totalShipping = lineItems.reduce((sum: number, p: any) => sum + p.shippingCost, 0)
    const totalSellingPrice = lineItems.reduce(
      (sum: number, p: any) => sum + (p.sellingPrice || 0) * p.quantity,
      0 as number
    )
    const averageMargin =
      lineItems.length > 0
        ? lineItems.reduce((sum: number, p: any) => sum + (p.margin || 0), 0) /
          lineItems.length
        : 0

    return {
      ...project,
      products,
      summary: {
        totalCost,
        totalShipping,
        totalSellingPrice,
        averageMargin,
        productCount: lineItems.length,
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
      Object.entries(updates).filter(([, val]: [string, unknown]) => val !== undefined)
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

    // Delete all line items (products remain in org catalog)
    const lineItems = await ctx.db
      .query('projectProductLineItems')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    for (const item of lineItems) {
      await ctx.db.delete(item._id)
    }

    await ctx.db.delete(args.projectId)
    return args.projectId
  },
})

// Add product to project (creates/finds product in org catalog, then adds line item)
export const addProduct = mutation({
  args: {
    projectId: v.id('procurementProjects'),
    organizationId: v.id('organizations'), // organization the product belongs to
    type: v.optional(v.union(v.literal('physical'), v.literal('digital'))),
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

    // Create or find product in organization catalog
    let productId: Id<'products'>
    const existingProducts = await ctx.db
      .query('products')
      .withIndex('by_organization', (q: any) =>
        q.eq('organizationId', args.organizationId)
      )
      .collect()

    const existing = existingProducts.find(
      (p: any) =>
        p.name === args.name &&
        (args.sku ? p.sku === args.sku : !p.sku)
    )

    if (existing) {
      productId = existing._id
      // Optionally update type/description/dimensions if provided and product has none
      const updates: Record<string, any> = {}
      if (args.type !== undefined && existing.type === undefined) updates.type = args.type
      if (args.description && !existing.description) updates.description = args.description
      if (args.weight !== undefined && existing.weight === undefined) updates.weight = args.weight
      if (args.length !== undefined && existing.length === undefined) updates.length = args.length
      if (args.width !== undefined && existing.width === undefined) updates.width = args.width
      if (args.height !== undefined && existing.height === undefined) updates.height = args.height
      if (Object.keys(updates).length > 0) {
        await ctx.db.patch(productId, updates)
      }
    } else {
      productId = await ctx.db.insert('products', {
        organizationId: args.organizationId,
        type: args.type ?? 'physical',
        name: args.name,
        sku: args.sku,
        description: args.description,
        weight: args.weight,
        length: args.length,
        width: args.width,
        height: args.height,
      })
    }

    // Calculate unit cost in JPY
    const unitCostJPY = await convertToJPY(
      ctx,
      args.unitCost,
      args.currency,
      args.exchangeRateId
    )

    // Calculate volumetric weight if dimensions provided (physical products only)
    let volumetricWeight: number | undefined
    if (args.type !== 'digital' && args.length && args.width && args.height) {
      volumetricWeight = calculateVolumetricWeight(
        args.length,
        args.width,
        args.height
      )
    }

    // Calculate shipping cost (digital products have no shipping)
    const shippingCost =
      args.type === 'digital'
        ? 0
        : await calculateShippingCost(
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

    return await ctx.db.insert('projectProductLineItems', {
      projectId: args.projectId,
      productId,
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

// Update line item (and optionally product catalog)
export const updateProduct = mutation({
  args: {
    productId: v.id('projectProductLineItems'), // line item id
    type: v.optional(v.union(v.literal('physical'), v.literal('digital'))),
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

    const lineItem = await ctx.db.get(args.productId)
    if (!lineItem) {
      throw new Error('Line item not found')
    }

    const project = await ctx.db.get(lineItem.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    if (project.ownerId !== userId) {
      throw new Error('Only the owner can edit products in this project')
    }

    // Update product catalog if name/sku/description changed
    const catalogProduct = await ctx.db.get(lineItem.productId)
    if (catalogProduct && (args.type !== undefined || args.name !== undefined || args.sku !== undefined || args.description !== undefined)) {
      const productUpdates: Record<string, any> = {}
      if (args.type !== undefined) productUpdates.type = args.type
      if (args.name !== undefined) productUpdates.name = args.name
      if (args.sku !== undefined) productUpdates.sku = args.sku
      if (args.description !== undefined) productUpdates.description = args.description
      if (args.weight !== undefined && catalogProduct.weight === undefined) productUpdates.weight = args.weight
      if (args.length !== undefined && catalogProduct.length === undefined) productUpdates.length = args.length
      if (args.width !== undefined && catalogProduct.width === undefined) productUpdates.width = args.width
      if (args.height !== undefined && catalogProduct.height === undefined) productUpdates.height = args.height
      if (Object.keys(productUpdates).length > 0) {
        await ctx.db.patch(lineItem.productId, productUpdates)
      }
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

    let unitCostJPY = lineItem.unitCostJPY
    let shippingCost = lineItem.shippingCost
    let totalCost = lineItem.totalCost
    let volumetricWeight = lineItem.volumetricWeight
    let margin = lineItem.margin
    let sellingPrice = args.sellingPrice ?? lineItem.sellingPrice

    if (needsRecalculation) {
      const finalUnitCost = args.unitCost ?? lineItem.unitCost
      const finalCurrency = args.currency ?? lineItem.currency
      const finalExchangeRateId =
        args.exchangeRateId ?? lineItem.exchangeRateId
      const finalQuantity = args.quantity ?? lineItem.quantity
      const finalWeight = args.weight ?? lineItem.weight ?? catalogProduct?.weight
      const finalLength = args.length ?? lineItem.length ?? catalogProduct?.length
      const finalWidth = args.width ?? lineItem.width ?? catalogProduct?.width
      const finalHeight = args.height ?? lineItem.height ?? catalogProduct?.height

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

      const effectiveType = args.type ?? catalogProduct?.type ?? 'physical'

      // Recalculate volumetric weight (physical products only)
      if (effectiveType !== 'digital' && finalLength && finalWidth && finalHeight) {
        volumetricWeight = calculateVolumetricWeight(
          finalLength,
          finalWidth,
          finalHeight
        )
      }

      // Recalculate shipping (digital products have no shipping)
      shippingCost =
        effectiveType === 'digital'
          ? 0
          : await calculateShippingCost(ctx, finalWeight, volumetricWeight)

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

    const { productId: _lineItemId, ...updates } = args
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, val]: [string, unknown]) => val !== undefined)
    )

    // Only patch line item fields (not product catalog fields)
    const lineItemPatchFields = [
      'quantity', 'unitCost', 'currency', 'exchangeRateId',
      'weight', 'length', 'width', 'height',
      'sellingPrice', 'expectedMargin', 'notes'
    ]
    const lineItemUpdates = Object.fromEntries(
      Object.entries(filteredUpdates).filter(([k]) => lineItemPatchFields.includes(k))
    )

    const patchData: Record<string, any> = {
      ...lineItemUpdates,
      unitCostJPY,
      shippingCost,
      totalCost,
      volumetricWeight,
      margin,
      sellingPrice,
    }
    if (needsRecalculation) {
      const finalCurrency = args.currency ?? lineItem.currency
      patchData.exchangeRateId =
        finalCurrency === 'JPY'
          ? undefined
          : args.exchangeRateId ?? lineItem.exchangeRateId
    } else if (args.exchangeRateId !== undefined) {
      patchData.exchangeRateId = args.exchangeRateId
    }

    await ctx.db.patch(args.productId, patchData)

    return args.productId
  },
})

// Remove product from project (deletes line item, product stays in catalog)
export const removeProduct = mutation({
  args: {
    productId: v.id('projectProductLineItems'), // line item id
  },
  handler: async (ctx, args) => {
    const userId = await getCurrentUserId(ctx)

    const lineItem = await ctx.db.get(args.productId)
    if (!lineItem) {
      throw new Error('Line item not found')
    }

    const project = await ctx.db.get(lineItem.projectId)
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
        type: v.optional(v.union(v.literal('physical'), v.literal('digital'))),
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

    const lineItemIds: Array<Id<'projectProductLineItems'>> = []
    const rateMap: Record<string, Id<'exchangeRates'>> = {}
    for (const item of args.exchangeRateByCurrency ?? []) {
      rateMap[item.currency] = item.exchangeRateId
    }

    const existingProducts = await ctx.db
      .query('products')
      .withIndex('by_organization', (q: any) =>
        q.eq('organizationId', project.organizationId)
      )
      .collect()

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

      // Create or find product in org catalog
      const existing = existingProducts.find(
        (p: any) =>
          p.name === productData.name &&
          (productData.sku ? p.sku === productData.sku : !p.sku)
      )
      let productId: Id<'products'>
      if (existing) {
        productId = existing._id
      } else {
        productId = await ctx.db.insert('products', {
          organizationId: project.organizationId,
          type: productData.type ?? 'physical',
          name: productData.name,
          sku: productData.sku,
          description: productData.description,
          weight: productData.weight,
          length: productData.length,
          width: productData.width,
          height: productData.height,
        })
        existingProducts.push({ _id: productId, name: productData.name, sku: productData.sku } as any)
      }

      // Calculate unit cost in JPY
      const unitCostJPY = await convertToJPY(
        ctx,
        productData.unitCost,
        productData.currency,
        exchangeRateId
      )

      const productType = productData.type ?? 'physical'

      // Calculate volumetric weight if dimensions provided (physical products only)
      let volumetricWeight: number | undefined
      if (
        productType !== 'digital' &&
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

      // Calculate shipping cost (digital products have no shipping)
      const shippingCost =
        productType === 'digital'
          ? 0
          : await calculateShippingCost(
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

      const lineItemId = await ctx.db.insert('projectProductLineItems', {
        projectId: args.projectId,
        productId,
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

      lineItemIds.push(lineItemId)
    }

    return lineItemIds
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

    const lineItems = await ctx.db
      .query('projectProductLineItems')
      .withIndex('by_project', (q: any) => q.eq('projectId', args.projectId))
      .collect()

    for (const item of lineItems) {
      const product = await ctx.db.get(item.productId)
      const productType = product?.type ?? 'physical'

      // Recalculate unit cost in JPY (use line item's exchangeRateId when present)
      const unitCostJPY = await convertToJPY(
        ctx,
        item.unitCost,
        item.currency,
        item.exchangeRateId
      )

      // Recalculate volumetric weight (physical products only)
      let volumetricWeight: number | undefined
      if (
        productType !== 'digital' &&
        item.length &&
        item.width &&
        item.height
      ) {
        volumetricWeight = calculateVolumetricWeight(
          item.length,
          item.width,
          item.height
        )
      }

      // Recalculate shipping (digital products have no shipping)
      const shippingCost =
        productType === 'digital'
          ? 0
          : await calculateShippingCost(
              ctx,
              item.weight,
              volumetricWeight
            )

      // Recalculate total cost
      const totalCost = unitCostJPY * item.quantity + shippingCost

      // Recalculate selling price and margin if expected margin set
      let sellingPrice = item.sellingPrice
      let margin = item.margin
      if (item.expectedMargin !== undefined) {
        sellingPrice = adjustPriceForMargin(totalCost, item.expectedMargin)
        margin = calculateMargin(totalCost, sellingPrice)
      } else if (sellingPrice !== undefined) {
        margin = calculateMargin(totalCost, sellingPrice)
      }

      await ctx.db.patch(item._id, {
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
