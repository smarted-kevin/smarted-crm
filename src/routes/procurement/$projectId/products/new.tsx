import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MarginCalculator } from '@/components/MarginCalculator'
import { ShippingCalculator } from '@/components/ShippingCalculator'

export const Route = createFileRoute(
  '/procurement/$projectId/products/new'
)({
  component: () => <NewProductPage />,
})

function NewProductPage() {
  const { projectId } = Route.useParams()
  const navigate = useNavigate()
  const addProduct = useMutation(api.procurement.addProduct)
  const project = useQuery(api.procurement.getProject, {
    projectId: projectId as Id<'procurementProjects'>,
  })
  const organizations = useQuery(api.organizations.listOrganizations, {})
  const projectRates = useQuery(api.procurement.getExchangeRatesForProject, {
    projectId: projectId as Id<'procurementProjects'>,
  })

  const [organizationId, setOrganizationId] = useState<string>('')
  const [type, setType] = useState<'physical' | 'digital'>('physical')
  const [name, setName] = useState('')

  useEffect(() => {
    if (project && !organizationId) {
      setOrganizationId(project.organizationId)
    }
  }, [project, organizationId])
  const [sku, setSku] = useState('')
  const [description, setDescription] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unitCost, setUnitCost] = useState('')
  // "JPY" = no conversion; otherwise = exchange rate ID (currency derived from rate)
  const [exchangeRateSelection, setExchangeRateSelection] = useState<string>('')
  const [weight, setWeight] = useState<number | undefined>()
  const [length, setLength] = useState<number | undefined>()
  const [width, setWidth] = useState<number | undefined>()
  const [height, setHeight] = useState<number | undefined>()
  const [expectedMargin, setExpectedMargin] = useState<number | undefined>()
  const [sellingPrice, setSellingPrice] = useState<number | undefined>()
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isJPY = exchangeRateSelection === 'JPY'
  const selectedRate = projectRates?.find(
    (r) => r._id === exchangeRateSelection
  )
  const currency = isJPY ? 'JPY' : selectedRate?.fromCurrency ?? ''
  const exchangeRateId = isJPY ? undefined : (selectedRate?._id as Id<'exchangeRates'> | undefined)

  // Calculate estimated cost for preview
  const estimatedCostJPY = (() => {
    if (!unitCost || !quantity) return 0
    const cost = parseFloat(unitCost)
    const qty = parseFloat(quantity)
    if (isNaN(cost) || isNaN(qty)) return 0
    if (isJPY) return cost * qty
    const jpyRate = selectedRate?.rate ?? 0
    return cost * jpyRate * qty
  })()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !unitCost || !quantity) return
    if (!organizationId) {
      alert('Please select an organization for this product.')
      return
    }
    if (!exchangeRateSelection) {
      alert(
        'Please select a currency / exchange rate. Add rates in the project if none are available.'
      )
      return
    }

    setIsSubmitting(true)
    try {
      await addProduct({
        projectId: projectId as Id<'procurementProjects'>,
        organizationId: organizationId as Id<'organizations'>,
        type,
        name: name.trim(),
        sku: sku.trim() || undefined,
        description: description.trim() || undefined,
        quantity: parseFloat(quantity),
        unitCost: parseFloat(unitCost),
        currency,
        exchangeRateId,
        weight,
        length,
        width,
        height,
        expectedMargin,
        notes: notes.trim() || undefined,
      })
      navigate({
        to: "/procurement/$projectId",
        params: { projectId: projectId  },
      })
    } catch (error: any) {
      console.error('Failed to add product:', error)
      alert(error.message || 'Failed to add product. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link
          to="/procurement/$projectId"
          params={{ projectId }}
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project
        </Link>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Product Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="organization">Organization *</Label>
                  <Select
                    value={organizationId}
                    onValueChange={setOrganizationId}
                    required
                  >
                    <SelectTrigger id="organization">
                      <SelectValue placeholder="Select organization..." />
                    </SelectTrigger>
                    <SelectContent>
                      {organizations?.map((org) => (
                        <SelectItem key={org._id} value={org._id}>
                          {org.name}
                        </SelectItem>
                      ))}
                      {(!organizations || organizations.length === 0) && (
                        <SelectItem value="_none" disabled>
                          No organizations available
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    The organization this product belongs to (catalog).
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="type">Product Type</Label>
                  <Select
                    value={type}
                    onValueChange={(v) => setType(v as 'physical' | 'digital')}
                  >
                    <SelectTrigger id="type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="physical">Physical</SelectItem>
                      <SelectItem value="digital">Digital</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="name">Product Name *</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Notebook Set"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="sku">SKU</Label>
                    <Input
                      id="sku"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity *</Label>
                    <Input
                      id="quantity"
                      type="number"
                      step="1"
                      min="1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Product description..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="unitCost">Unit Cost *</Label>
                    <Input
                      id="unitCost"
                      type="number"
                      step="0.01"
                      min="0"
                      value={unitCost}
                      onChange={(e) => setUnitCost(e.target.value)}
                      placeholder="0.00"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="exchangeRate">Currency / Exchange Rate *</Label>
                    <Select
                      value={exchangeRateSelection}
                      onValueChange={setExchangeRateSelection}
                    >
                      <SelectTrigger id="exchangeRate">
                        <SelectValue placeholder="Select currency or rate..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="JPY">
                          JPY (no conversion needed)
                        </SelectItem>
                        {projectRates?.map((r) => (
                          <SelectItem key={r._id} value={r._id}>
                            {r.fromCurrency} @ {r.rate.toFixed(2)} (
                            {new Date(r.effectiveDate).toLocaleDateString()})
                          </SelectItem>
                        ))}
                        {(!projectRates || projectRates.length === 0) && (
                          <SelectItem value="_none" disabled>
                            No rates - add exchange rates in the project first
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    {(!projectRates || projectRates.length === 0) && (
                      <p className="text-sm text-muted-foreground">
                        Add exchange rates in the project to enable currency conversion.
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea
                    id="notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    placeholder="Additional notes..."
                  />
                </div>
              </CardContent>
            </Card>

            {type === 'physical' && (
              <ShippingCalculator
                weight={weight}
                length={length}
                width={width}
                height={height}
                onWeightChange={setWeight}
                onLengthChange={setLength}
                onWidthChange={setWidth}
                onHeightChange={setHeight}
              />
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <MarginCalculator
              cost={estimatedCostJPY}
              expectedMargin={expectedMargin}
              sellingPrice={sellingPrice}
              onExpectedMarginChange={setExpectedMargin}
              onSellingPriceChange={setSellingPrice}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Estimated Cost</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {new Intl.NumberFormat('ja-JP', {
                    style: 'currency',
                    currency: 'JPY',
                    minimumFractionDigits: 0,
                  }).format(estimatedCostJPY)}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {type === 'digital'
                    ? 'Estimated cost in JPY (digital product, no shipping)'
                    : 'Estimated cost in JPY (shipping not included)'}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="flex gap-4 mt-6">
          <Button type="submit" disabled={isSubmitting} className="flex-1">
            {isSubmitting ? 'Adding...' : 'Add Product'}
          </Button>
          <Link to="/procurement/$projectId" params={{ projectId }}>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
        </div>
      </form>
    </div>
  )
}
