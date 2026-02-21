import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface ShippingCalculatorProps {
  weight: number | undefined
  length: number | undefined
  width: number | undefined
  height: number | undefined
  onWeightChange: (weight: number | undefined) => void
  onLengthChange: (length: number | undefined) => void
  onWidthChange: (width: number | undefined) => void
  onHeightChange: (height: number | undefined) => void
}

export function ShippingCalculator({
  weight,
  length,
  width,
  height,
  onWeightChange,
  onLengthChange,
  onWidthChange,
  onHeightChange,
}: ShippingCalculatorProps) {
  const calculateVolumetricWeight = (
    length: number,
    width: number,
    height: number
  ): number => {
    return (length * width * height) / 5000
  }

  const volumetricWeight =
    length && width && height
      ? calculateVolumetricWeight(length, width, height)
      : undefined

  const chargeableWeight = Math.max(
    weight || 0,
    volumetricWeight || 0
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Shipping Calculator</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="weight">Weight (kg)</Label>
          <Input
            id="weight"
            type="number"
            step="0.01"
            min="0"
            value={weight ?? ''}
            onChange={(e) => {
              const value = e.target.value
              if (value === '') {
                onWeightChange(undefined)
              } else {
                const w = parseFloat(value)
                if (!isNaN(w) && w >= 0) {
                  onWeightChange(w)
                }
              }
            }}
            placeholder="e.g., 2.5"
          />
        </div>

        <div className="space-y-2">
          <Label>Dimensions (cm)</Label>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Input
                type="number"
                step="0.1"
                min="0"
                value={length ?? ''}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === '') {
                    onLengthChange(undefined)
                  } else {
                    const l = parseFloat(value)
                    if (!isNaN(l) && l >= 0) {
                      onLengthChange(l)
                    }
                  }
                }}
                placeholder="Length"
              />
            </div>
            <div>
              <Input
                type="number"
                step="0.1"
                min="0"
                value={width ?? ''}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === '') {
                    onWidthChange(undefined)
                  } else {
                    const w = parseFloat(value)
                    if (!isNaN(w) && w >= 0) {
                      onWidthChange(w)
                    }
                  }
                }}
                placeholder="Width"
              />
            </div>
            <div>
              <Input
                type="number"
                step="0.1"
                min="0"
                value={height ?? ''}
                onChange={(e) => {
                  const value = e.target.value
                  if (value === '') {
                    onHeightChange(undefined)
                  } else {
                    const h = parseFloat(value)
                    if (!isNaN(h) && h >= 0) {
                      onHeightChange(h)
                    }
                  }
                }}
                placeholder="Height"
              />
            </div>
          </div>
        </div>

        {(weight || volumetricWeight) && (
          <div className="pt-2 border-t space-y-1">
            {weight && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Actual Weight:</span>
                <span className="font-medium">{weight} kg</span>
              </div>
            )}
            {volumetricWeight && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  Volumetric Weight:
                </span>
                <span className="font-medium">
                  {volumetricWeight.toFixed(2)} kg
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm font-medium pt-1">
              <span>Chargeable Weight:</span>
              <span>{chargeableWeight.toFixed(2)} kg</span>
            </div>
            <p className="text-xs text-muted-foreground pt-1">
              Shipping cost is calculated using the higher of actual or
              volumetric weight
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
