import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { ArrowLeft, Trash2 } from 'lucide-react'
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { MarginCalculator } from '@/components/MarginCalculator'
import { ShippingCalculator } from '@/components/ShippingCalculator'

export const Route = createFileRoute(
  '/procurement/$projectId/products/$productId/edit'
)({
  component: () => <EditProductPage />,
})

function EditProductPage() {
  const { projectId, productId } = Route.useParams()
  const navigate = useNavigate()
  const updateProduct = useMutation(api.procurement.updateProduct)
  const removeProduct = useMutation(api.procurement.removeProduct)
  const project = useQuery(api.procurement.getProject, {
    projectId: projectId as Id<'procurementProjects'>,
  })
  const projectRates = useQuery(api.procurement.getExchangeRatesForProject, {
    projectId: projectId as Id<'procurementProjects'>,
  })

  const product = project?.products.find((p) => p._id === productId)

  const [type, setType] = useState<'physical' | 'digital'>('physical')
  const [name, setName] = useState('')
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
  const [isRemoving, setIsRemoving] = useState(false)

  const isJPY = exchangeRateSelection === 'JPY'
  const selectedRate = projectRates?.find(
    (r) => r._id === exchangeRateSelection
  )
  const currency = isJPY ? 'JPY' : selectedRate?.fromCurrency ?? ''
  const exchangeRateId = isJPY
    ? undefined
    : (selectedRate?._id as Id<'exchangeRates'> | undefined)

  useEffect(() => {
    if (product) {
      setType((product as { type?: 'physical' | 'digital' }).type ?? 'physical')
      setName(product.name)
      setSku(product.sku || '')
      setDescription(product.description || '')
      setQuantity(product.quantity.toString())
      setUnitCost(product.unitCost.toString())
      setExchangeRateSelection(
        product.currency === 'JPY'
          ? 'JPY'
          : (product as { exchangeRateId?: Id<'exchangeRates'> })
              .exchangeRateId ?? ''
      )
      setWeight(product.weight)
      setLength(product.length)
      setWidth(product.width)
      setHeight(product.height)
      setExpectedMargin(product.expectedMargin)
      setSellingPrice(
        product.sellingPrice != null ? Math.round(product.sellingPrice) : undefined
      )
      setNotes(product.notes || '')
    }
  }, [product])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !unitCost || !quantity) return
    if (!exchangeRateSelection) {
      alert(
        'Please select a currency / exchange rate. Add rates in the project if none are available.'
      )
      return
    }

    setIsSubmitting(true)
    try {
      await updateProduct({
        productId: productId as Id<'projectProductLineItems'>,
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
        sellingPrice,
        expectedMargin,
        notes: notes.trim() || undefined,
      })
      navigate({
        to: `/procurement/${projectId}`,
      })
    } catch (error: any) {
      console.error('Failed to update product:', error)
      alert(error.message || 'Failed to update product. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRemove = async () => {
    setIsRemoving(true)
    try {
      await removeProduct({
        productId: productId as Id<'projectProductLineItems'>,
      })
      navigate({
        to: '/procurement/$projectId',
        params: { projectId },
      })
    } catch (error: any) {
      console.error('Failed to remove product:', error)
      alert(error.message || 'Failed to remove product. Please try again.')
    } finally {
      setIsRemoving(false)
    }
  }

  if (project === undefined) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Product not found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This product may have been deleted.
            </p>
            <Link to="/procurement/$projectId" params={{ projectId }}>
              <Button>Back to Project</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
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
                        Add exchange rates in the project to enable currency
                        conversion.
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
              cost={product.totalCost}
              expectedMargin={expectedMargin}
              sellingPrice={sellingPrice}
              onExpectedMarginChange={setExpectedMargin}
              onSellingPriceChange={setSellingPrice}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Current Cost</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {new Intl.NumberFormat('ja-JP', {
                    style: 'currency',
                    currency: 'JPY',
                    minimumFractionDigits: 0,
                  }).format(product.totalCost)}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {type === 'physical' ? 'Includes shipping cost' : 'Digital product (no shipping)'}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="flex gap-4 mt-6">
          <Button type="submit" disabled={isSubmitting} className="flex-1">
            {isSubmitting ? 'Updating...' : 'Update Product'}
          </Button>
          <Link to="/procurement/$projectId" params={{ projectId }}>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="destructive"
                disabled={isRemoving}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Remove
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove Product</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to remove "{product.name}" from this
                  project? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleRemove}
                  className="bg-destructive text-white hover:bg-destructive/90 hover:text-white"
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </form>
    </div>
  )
}
