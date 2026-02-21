import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface MarginCalculatorProps {
  cost: number
  expectedMargin: number | undefined
  sellingPrice: number | undefined
  onExpectedMarginChange: (margin: number | undefined) => void
  onSellingPriceChange: (price: number | undefined) => void
}

export function MarginCalculator({
  cost,
  expectedMargin,
  sellingPrice,
  onExpectedMarginChange,
  onSellingPriceChange,
}: MarginCalculatorProps) {
  const calculateMargin = (cost: number, sellingPrice: number): number => {
    if (sellingPrice === 0) return 0
    return ((sellingPrice - cost) / sellingPrice) * 100
  }

  const calculatePriceForMargin = (
    cost: number,
    margin: number
  ): number => {
    if (margin >= 100) return 0
    const price = cost / (1 - margin / 100)
    return Math.round(price)
  }

  const actualMargin =
    sellingPrice !== undefined ? calculateMargin(cost, sellingPrice) : undefined

  const calculatedPrice =
    expectedMargin !== undefined
      ? calculatePriceForMargin(cost, expectedMargin)
      : undefined

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Margin Calculator</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="expectedMargin">Expected Margin (%)</Label>
          <Input
            id="expectedMargin"
            type="number"
            step="0.1"
            min="0"
            max="99.9"
            value={expectedMargin ?? ''}
            onChange={(e) => {
              const value = e.target.value
              if (value === '') {
                onExpectedMarginChange(undefined)
              } else {
                const margin = parseFloat(value)
                if (!isNaN(margin) && margin >= 0 && margin < 100) {
                  onExpectedMarginChange(margin)
                  const calculated = calculatePriceForMargin(cost, margin)
                  onSellingPriceChange(calculated)
                }
              }
            }}
            placeholder="e.g., 25.5"
          />
          {calculatedPrice !== undefined && (
            <p className="text-sm text-muted-foreground">
              Calculated selling price:{' '}
              {new Intl.NumberFormat('ja-JP', {
                style: 'currency',
                currency: 'JPY',
                minimumFractionDigits: 0,
              }).format(calculatedPrice)}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="sellingPrice">Selling Price (JPY)</Label>
          <Input
            id="sellingPrice"
            type="number"
            step="1"
            min="0"
            value={sellingPrice ?? ''}
            onChange={(e) => {
              const value = e.target.value
              if (value === '') {
                onSellingPriceChange(undefined)
                onExpectedMarginChange(undefined)
              } else {
                const price = parseFloat(value)
                if (!isNaN(price) && price >= 0) {
                  const roundedPrice = Math.round(price)
                  onSellingPriceChange(roundedPrice)
                  const rawMargin = calculateMargin(cost, roundedPrice)
                  const margin = Math.round(
                    Math.max(0, Math.min(99.9, rawMargin)) * 10
                  ) / 10
                  onExpectedMarginChange(margin)
                }
              }
            }}
            placeholder="Enter selling price"
          />
          {actualMargin !== undefined && (
            <p className="text-sm text-muted-foreground">
              Actual margin: {actualMargin.toFixed(1)}%
            </p>
          )}
        </div>

        <div className="pt-2 border-t">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Total Cost:</span>
            <span className="font-medium">
              {new Intl.NumberFormat('ja-JP', {
                style: 'currency',
                currency: 'JPY',
                minimumFractionDigits: 0,
              }).format(cost)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
