import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import {
  ArrowLeft,
  Building2,
  DollarSign,
  Edit,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react'
import { useState } from 'react'

import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { CSVImportDialog } from '@/components/CSVImportDialog'

const COMMON_CURRENCIES = ['USD', 'GBP', 'EUR', 'CNY', 'AUD', 'CAD', 'CHF']

export const Route = createFileRoute('/procurement/$projectId/')({
  component: () => <ProjectDetailPage />,
})

function ProjectDetailPage() {
  const { projectId } = Route.useParams()
  const navigate = useNavigate()
  const project = useQuery(api.procurement.getProject, {
    projectId: projectId as Id<'procurementProjects'>,
  })
  const organization = useQuery(
    api.organizations.getOrganization,
    project?.organizationId
      ? { organizationId: project.organizationId }
      : 'skip'
  )
  const projectExchangeRates = useQuery(
    api.procurement.getExchangeRatesForProject,
    project ? { projectId: projectId as Id<'procurementProjects'> } : 'skip'
  )
  const deleteProject = useMutation(api.procurement.deleteProject)
  const recalculateTotals = useMutation(
    api.procurement.recalculateProjectTotals
  )
  const addExchangeRateToProject = useMutation(
    api.procurement.addExchangeRateToProject
  )
  const updateProjectExchangeRate = useMutation(
    api.procurement.updateProjectExchangeRate
  )
  const removeProjectExchangeRate = useMutation(
    api.procurement.removeProjectExchangeRate
  )
  const [isCSVDialogOpen, setIsCSVDialogOpen] = useState(false)
  const [isRecalculating, setIsRecalculating] = useState(false)
  const [isAddRateDialogOpen, setIsAddRateDialogOpen] = useState(false)
  const [editingRate, setEditingRate] = useState<{
    id: Id<'exchangeRates'>
    fromCurrency: string
    rate: number
    effectiveDate: string
  } | null>(null)
  const [newCurrency, setNewCurrency] = useState('USD')
  const [newRate, setNewRate] = useState('')
  const [newEffectiveDate, setNewEffectiveDate] = useState(
    new Date().toISOString().split('T')[0]
  )

  const handleDelete = async () => {
    try {
      await deleteProject({
        projectId: projectId as Id<'procurementProjects'>,
      })
      navigate({ to: '/procurement' })
    } catch (error: any) {
      alert(error.message || 'Failed to delete project')
    }
  }

  const handleRecalculate = async () => {
    setIsRecalculating(true)
    try {
      await recalculateTotals({
        projectId: projectId as Id<'procurementProjects'>,
      })
    } catch (error: any) {
      alert(error.message || 'Failed to recalculate totals')
    } finally {
      setIsRecalculating(false)
    }
  }

  const handleAddRate = async () => {
    if (!newRate || parseFloat(newRate) <= 0) {
      alert('Please enter a valid rate')
      return
    }
    try {
      await addExchangeRateToProject({
        projectId: projectId as Id<'procurementProjects'>,
        fromCurrency: newCurrency,
        rate: parseFloat(newRate),
        effectiveDate: newEffectiveDate,
      })
      setNewCurrency('USD')
      setNewRate('')
      setNewEffectiveDate(new Date().toISOString().split('T')[0])
      setIsAddRateDialogOpen(false)
    } catch (error: any) {
      alert(error.message || 'Failed to add exchange rate')
    }
  }

  const handleUpdateRate = async () => {
    if (!editingRate || !editingRate.rate || editingRate.rate <= 0) return
    try {
      await updateProjectExchangeRate({
        exchangeRateId: editingRate.id,
        rate: editingRate.rate,
        effectiveDate: editingRate.effectiveDate,
      })
      setEditingRate(null)
    } catch (error: any) {
      alert(error.message || 'Failed to update exchange rate')
    }
  }

  const handleRemoveRate = async (exchangeRateId: Id<'exchangeRates'>) => {
    try {
      await removeProjectExchangeRate({ exchangeRateId })
    } catch (error: any) {
      alert(error.message || 'Failed to remove exchange rate')
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ja-JP', {
      style: 'currency',
      currency: 'JPY',
      minimumFractionDigits: 0,
    }).format(amount)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'default'
      case 'completed':
        return 'secondary'
      case 'cancelled':
        return 'destructive'
      default:
        return 'outline'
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

  if (project === null) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Project not found</h3>
            <p className="text-sm text-muted-foreground mb-4">
              This project may have been deleted or you don't have access to it.
            </p>
            <Link to="/procurement">
              <Button>Back to Projects</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-2xl font-bold">{project.name}</h1>
                <Badge variant={getStatusColor(project.status)}>
                  {project.status}
                </Badge>
              </div>
              {organization && (
                <div className="flex items-center gap-2 mb-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <Link
                    to="/organizations/$id"
                    params={{ id: project.organizationId }}
                    className="text-sm text-muted-foreground hover:text-foreground"
                  >
                    {organization.name}
                  </Link>
                </div>
              )}
              {project.expectedDeliveryDate && (
                <p className="text-muted-foreground">
                  Expected Delivery:{' '}
                  {new Date(
                    project.expectedDeliveryDate
                  ).toLocaleDateString()}
                </p>
              )}
              {project.notes && (
                <p className="text-sm text-muted-foreground mt-2">
                  {project.notes}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link
                  to="/procurement/$projectId/products/new"
                  params={{ projectId }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Product
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCSVDialogOpen(true)}
              >
                <Upload className="mr-2 h-4 w-4" />
                Import CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRecalculate}
                disabled={isRecalculating}
              >
                <RefreshCw
                  className={`mr-2 h-4 w-4 ${
                    isRecalculating ? 'animate-spin' : ''
                  }`}
                />
                Recalculate
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete Project</AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you sure you want to delete "{project.name}"? This
                      action cannot be undone. All products in this project
                      will be deleted.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(project.summary.totalCost)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Shipping
            </CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(project.summary.totalShipping)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Selling Price
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(project.summary.totalSellingPrice)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Average Margin
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {project.summary.averageMargin.toFixed(1)}%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Exchange Rates */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Exchange Rates</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Add exchange rates for this project. Select a rate when adding
                products.
              </p>
            </div>
            <Dialog open={isAddRateDialogOpen} onOpenChange={setIsAddRateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Rate
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Exchange Rate</DialogTitle>
                  <DialogDescription>
                    Add an exchange rate for converting to JPY. You can add
                    multiple rates per currency (e.g., different dates).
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
                    <Label htmlFor="rate">
                      Rate (1 {newCurrency} = ? JPY)
                    </Label>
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
                </div>
                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => setIsAddRateDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button onClick={handleAddRate}>Add Rate</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {projectExchangeRates === undefined ? (
            <div className="text-center py-6 text-muted-foreground">
              Loading...
            </div>
          ) : projectExchangeRates.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground">
              <p>No exchange rates for this project yet.</p>
              <p className="text-sm mt-2">
                Add rates to enable currency conversion when adding products.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Currency</TableHead>
                  <TableHead>Rate (JPY)</TableHead>
                  <TableHead>Effective Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projectExchangeRates.map((rate) => (
                  <TableRow key={rate._id}>
                    <TableCell className="font-medium">
                      {rate.fromCurrency}
                    </TableCell>
                    <TableCell>{rate.rate.toFixed(2)}</TableCell>
                    <TableCell>
                      {new Date(rate.effectiveDate).toLocaleDateString()}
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
                            })
                          }
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="sm">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Remove Exchange Rate
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                Remove {rate.fromCurrency} @ {rate.rate}? Products
                                using this rate will need to be updated.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleRemoveRate(rate._id)}
                              >
                                Remove
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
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

      {/* Products Table */}
      <Card>
        <CardHeader>
          <CardTitle>Products ({project.summary.productCount})</CardTitle>
        </CardHeader>
        <CardContent>
          {project.products.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium mb-2">No products yet</p>
              <p className="text-sm mb-4">
                Add products manually or import from CSV
              </p>
              <div className="flex gap-2 justify-center">
                <Button asChild>
                  <Link
                    to="/procurement/$projectId/products/new"
                    params={{ projectId }}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add Product
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsCSVDialogOpen(true)}
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Import CSV
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="text-right">Unit Cost</TableHead>
                    <TableHead>Currency</TableHead>
                    <TableHead className="text-right">Cost (JPY)</TableHead>
                    <TableHead className="text-right">Weight</TableHead>
                    <TableHead className="text-right">Shipping</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                    <TableHead className="text-right">
                      Selling Price
                    </TableHead>
                    <TableHead className="text-right">Margin</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {project.products.map((product) => (
                    <TableRow key={product._id}>
                      <TableCell className="font-medium">
                        {product.name}
                      </TableCell>
                      <TableCell className="capitalize">
                        {(product as { type?: 'physical' | 'digital' }).type ?? 'physical'}
                      </TableCell>
                      <TableCell>{product.sku || '-'}</TableCell>
                      <TableCell className="text-right">
                        {product.quantity}
                      </TableCell>
                      <TableCell className="text-right">
                        {product.unitCost.toFixed(2)}
                      </TableCell>
                      <TableCell>{product.currency}</TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(product.unitCostJPY)}
                      </TableCell>
                      <TableCell className="text-right">
                        {product.weight
                          ? `${product.weight} kg`
                          : product.volumetricWeight
                            ? `${product.volumetricWeight.toFixed(2)} kg (vol)`
                            : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(product.shippingCost)}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(product.totalCost)}
                      </TableCell>
                      <TableCell className="text-right">
                        {product.sellingPrice
                          ? formatCurrency(product.sellingPrice)
                          : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        {product.margin !== undefined
                          ? `${product.margin.toFixed(1)}%`
                          : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" asChild>
                            <Link
                              to="/procurement/$projectId/products/$productId/edit"
                              params={{
                                projectId,
                                productId: product._id,
                              }}
                            >
                              <Edit className="h-4 w-4" />
                            </Link>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* CSV Import Dialog */}
      <CSVImportDialog
        open={isCSVDialogOpen}
        onOpenChange={setIsCSVDialogOpen}
        projectId={projectId as Id<'procurementProjects'>}
      />
    </div>
  )
}
