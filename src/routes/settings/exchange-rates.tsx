import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { Edit, Plus } from 'lucide-react'
import { useState } from 'react'

import { api } from '~/convex/_generated/api'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export const Route = createFileRoute('/settings/exchange-rates')({
  component: () => <ExchangeRatesPage />,
})

const COMMON_CURRENCIES = ['USD', 'GBP', 'EUR', 'CNY', 'AUD', 'CAD', 'CHF']

function ExchangeRatesPage() {
  const exchangeRates = useQuery(api.procurement.getExchangeRates)
  const updateExchangeRate = useMutation(api.procurement.updateExchangeRate)

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [editingRate, setEditingRate] = useState<{
    id: string
    fromCurrency: string
    rate: number
    effectiveDate: string
    isActive: boolean
  } | null>(null)

  const [newCurrency, setNewCurrency] = useState('USD')
  const [newRate, setNewRate] = useState('')
  const [newEffectiveDate, setNewEffectiveDate] = useState(
    new Date().toISOString().split('T')[0]
  )
  const [newIsActive, setNewIsActive] = useState(true)

  const handleAddRate = async () => {
    if (!newRate || parseFloat(newRate) <= 0) {
      alert('Please enter a valid rate')
      return
    }

    try {
      await updateExchangeRate({
        fromCurrency: newCurrency,
        rate: parseFloat(newRate),
        effectiveDate: newEffectiveDate,
        isActive: newIsActive,
      })
      setNewCurrency('USD')
      setNewRate('')
      setNewEffectiveDate(new Date().toISOString().split('T')[0])
      setNewIsActive(true)
      setIsAddDialogOpen(false)
    } catch (error: any) {
      alert(error.message || 'Failed to add exchange rate')
    }
  }

  const handleUpdateRate = async () => {
    if (!editingRate || !editingRate.rate || editingRate.rate <= 0) {
      alert('Please enter a valid rate')
      return
    }

    try {
      await updateExchangeRate({
        fromCurrency: editingRate.fromCurrency,
        rate: editingRate.rate,
        effectiveDate: editingRate.effectiveDate,
        isActive: editingRate.isActive,
      })
      setEditingRate(null)
    } catch (error: any) {
      alert(error.message || 'Failed to update exchange rate')
    }
  }

  const handleToggleActive = async (rate: any) => {
    try {
      await updateExchangeRate({
        fromCurrency: rate.fromCurrency,
        rate: rate.rate,
        effectiveDate: rate.effectiveDate,
        isActive: !rate.isActive,
      })
    } catch (error: any) {
      alert(error.message || 'Failed to update exchange rate')
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Exchange Rates
            </h1>
            <p className="text-muted-foreground">
              Manage currency exchange rates for converting costs to Japanese Yen
              (JPY)
            </p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add Exchange Rate
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Exchange Rate</DialogTitle>
                <DialogDescription>
                  Add a new exchange rate for converting to JPY.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="currency">Currency</Label>
                  <Select value={newCurrency} onValueChange={setNewCurrency}>
                    <SelectTrigger id="currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COMMON_CURRENCIES.map((currency) => (
                        <SelectItem key={currency} value={currency}>
                          {currency}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="rate">Rate (1 {newCurrency} = ? JPY)</Label>
                  <Input
                    id="rate"
                    type="number"
                    step="0.01"
                    value={newRate}
                    onChange={(e) => setNewRate(e.target.value)}
                    placeholder="e.g., 150.50"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="effectiveDate">Effective Date</Label>
                  <Input
                    id="effectiveDate"
                    type="date"
                    value={newEffectiveDate}
                    onChange={(e) => setNewEffectiveDate(e.target.value)}
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div>
                    <Label htmlFor="active" className="font-medium">
                      Active
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Only active rates are used for conversions
                    </p>
                  </div>
                  <Switch
                    id="active"
                    checked={newIsActive}
                    onCheckedChange={setNewIsActive}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setIsAddDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button onClick={handleAddRate}>Add Rate</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Current Exchange Rates</CardTitle>
            <CardDescription>
              Exchange rates are used to convert product costs from various
              currencies to Japanese Yen (JPY).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {exchangeRates === undefined ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading...
              </div>
            ) : exchangeRates.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <p>No exchange rates configured yet.</p>
                <p className="text-sm mt-2">
                  Add your first exchange rate to get started.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Currency</TableHead>
                    <TableHead>Rate (JPY)</TableHead>
                    <TableHead>Effective Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exchangeRates.map((rate) => (
                    <TableRow key={rate._id}>
                      <TableCell className="font-medium">
                        {rate.fromCurrency}
                      </TableCell>
                      <TableCell>{rate.rate.toFixed(2)}</TableCell>
                      <TableCell>
                        {new Date(rate.effectiveDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={rate.isActive ? 'default' : 'secondary'}
                        >
                          {rate.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setEditingRate({
                                id: rate._id,
                                fromCurrency: rate.fromCurrency,
                                rate: rate.rate,
                                effectiveDate: rate.effectiveDate,
                                isActive: rate.isActive,
                              })
                            }
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Switch
                            checked={rate.isActive}
                            onCheckedChange={() => handleToggleActive(rate)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Edit Rate Dialog */}
        <Dialog
          open={!!editingRate}
          onOpenChange={(open) => !open && setEditingRate(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Exchange Rate</DialogTitle>
              <DialogDescription>
                Update the exchange rate for {editingRate?.fromCurrency} to JPY.
              </DialogDescription>
            </DialogHeader>
            {editingRate && (
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-rate">
                    Rate (1 {editingRate.fromCurrency} = ? JPY)
                  </Label>
                  <Input
                    id="edit-rate"
                    type="number"
                    step="0.01"
                    value={editingRate.rate}
                    onChange={(e) =>
                      setEditingRate({
                        ...editingRate,
                        rate: parseFloat(e.target.value) || 0,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-date">Effective Date</Label>
                  <Input
                    id="edit-date"
                    type="date"
                    value={editingRate.effectiveDate}
                    onChange={(e) =>
                      setEditingRate({
                        ...editingRate,
                        effectiveDate: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div>
                    <Label htmlFor="edit-active" className="font-medium">
                      Active
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Only active rates are used for conversions
                    </p>
                  </div>
                  <Switch
                    id="edit-active"
                    checked={editingRate.isActive}
                    onCheckedChange={(checked) =>
                      setEditingRate({ ...editingRate, isActive: checked })
                    }
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingRate(null)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateRate}>Save Changes</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
