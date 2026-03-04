import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { AlertCircle, Check, Download } from 'lucide-react'
import Papa from 'papaparse'

import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface CSVImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: Id<'procurementProjects'>
  organizationId?: Id<'organizations'>
}

const EXPECTED_COLUMNS = [
  'name',
  'type',
  'sku',
  'description',
  'quantity',
  'unitCost',
  'currency',
  'weight',
  'length',
  'width',
  'height',
  'expectedMargin',
  'notes',
] as const

type ColumnMapping = {
  [K in typeof EXPECTED_COLUMNS[number]]?: string
}

export function CSVImportDialog({
  open,
  onOpenChange,
  projectId,
  organizationId,
}: CSVImportDialogProps) {
  const importProducts = useMutation(api.procurement.importProductsFromCSV)
  const projectRates = useQuery(api.procurement.getExchangeRatesForProject, {
    projectId,
  })
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [csvData, setCsvData] = useState<any[]>([])
  const [csvHeaders, setCsvHeaders] = useState<string[]>([])
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({})
  const [exchangeRateByCurrency, setExchangeRateByCurrency] = useState<
    Record<string, Id<'exchangeRates'>>
  >({})
  const [errors, setErrors] = useState<string[]>([])
  const [isImporting, setIsImporting] = useState(false)
  const [importedCount, setImportedCount] = useState<number | null>(null)

  const handleDownloadTemplate = () => {
    const headerRow = EXPECTED_COLUMNS.join(',')
    const csv = `${headerRow}\n`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'products-import-template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setErrors(
            results.errors.map(
              (err) => `Row ${err.row}: ${err.message}`
            )
          )
          return
        }

        const data = results.data as any[]
        const headers = Object.keys(data[0] || {})

        setCsvHeaders(headers)
        setCsvData(data)
        setExchangeRateByCurrency({})
        setErrors([])
        setImportedCount(null)

        // Auto-map columns
        const autoMapping: ColumnMapping = {}
        headers.forEach((header) => {
          const lowerHeader = header.toLowerCase().trim()
          EXPECTED_COLUMNS.forEach((expected) => {
            if (
              lowerHeader === expected ||
              lowerHeader === expected.toLowerCase() ||
              lowerHeader.includes(expected.toLowerCase())
            ) {
              autoMapping[expected] = header
            }
          })
        })
        setColumnMapping(autoMapping)
      },
      error: (error) => {
        setErrors([`Failed to parse CSV: ${error.message}`])
      },
    })
  }

  // Extract unique non-JPY currencies from parsed CSV data
  const currenciesInCsv = useMemo(() => {
    const currencyCol = columnMapping.currency
    if (csvData.length === 0 || !currencyCol) return []
    const currencies = new Set<string>()
    csvData.forEach((row) => {
      const val = row[currencyCol]
      const currency = val
        ? String(val).toUpperCase().trim()
        : 'USD'
      if (currency && currency !== 'JPY') {
        currencies.add(currency)
      }
    })
    return Array.from(currencies).sort()
  }, [csvData, columnMapping.currency])

  const validateMapping = (): string[] => {
    const validationErrors: string[] = []

    if (!columnMapping.name) {
      validationErrors.push('Name column is required')
    }
    if (!columnMapping.quantity) {
      validationErrors.push('Quantity column is required')
    }
    if (!columnMapping.unitCost) {
      validationErrors.push('Unit Cost column is required')
    }
    if (!columnMapping.currency) {
      validationErrors.push('Currency column is required')
    }
    currenciesInCsv.forEach((curr) => {
      if (!exchangeRateByCurrency[curr]) {
        validationErrors.push(
          `Select an exchange rate for ${curr} (or add rates in the project first)`
        )
      }
    })

    return validationErrors
  }

  const handleImport = async () => {
    const validationErrors = validateMapping()
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      return
    }

    setIsImporting(true)
    setErrors([])

    try {
      const products = csvData.map((row) => {
        const getValue = (key: keyof ColumnMapping) => {
          const mappedColumn = columnMapping[key]
          if (!mappedColumn) return undefined
          const value = row[mappedColumn]
          return value === '' || value === null || value === undefined
            ? undefined
            : value
        }

        const parseNumber = (val: any): number | undefined => {
          if (val === undefined || val === null || val === '') return undefined
          const num = parseFloat(String(val).replace(/[^0-9.-]/g, ''))
          return isNaN(num) ? undefined : num
        }

        const rawType = getValue('type')
          ? String(getValue('type')).toLowerCase().trim()
          : 'physical'
        const type =
          rawType === 'digital' ? 'digital' : ('physical' as const)

        return {
          name: String(getValue('name') || '').trim(),
          type,
          sku: getValue('sku') ? String(getValue('sku')).trim() : undefined,
          description: getValue('description')
            ? String(getValue('description')).trim()
            : undefined,
          quantity: parseNumber(getValue('quantity')) || 1,
          unitCost: parseNumber(getValue('unitCost')) || 0,
          currency: String(getValue('currency') || 'USD').toUpperCase().trim(),
          weight: parseNumber(getValue('weight')),
          length: parseNumber(getValue('length')),
          width: parseNumber(getValue('width')),
          height: parseNumber(getValue('height')),
          expectedMargin: parseNumber(getValue('expectedMargin')),
          notes: getValue('notes')
            ? String(getValue('notes')).trim()
            : undefined,
        }
      })

      // Validate products
      const productErrors: string[] = []
      products.forEach((product, index) => {
        if (!product.name) {
          productErrors.push(`Row ${index + 2}: Name is required`)
        }
        if (!product.quantity || product.quantity <= 0) {
          productErrors.push(`Row ${index + 2}: Valid quantity is required`)
        }
        if (!product.unitCost || product.unitCost < 0) {
          productErrors.push(`Row ${index + 2}: Valid unit cost is required`)
        }
        if (!product.currency) {
          productErrors.push(`Row ${index + 2}: Currency is required`)
        }
      })

      if (productErrors.length > 0) {
        setErrors(productErrors)
        setIsImporting(false)
        return
      }

      const productIds = await importProducts({
        projectId,
        products,
        exchangeRateByCurrency: Object.entries(exchangeRateByCurrency).map(
          ([currency, exchangeRateId]) => ({ currency, exchangeRateId })
        ),
      })

      setImportedCount(productIds.length)
      setTimeout(() => {
        onOpenChange(false)
        // Reset state
        setCsvData([])
        setCsvHeaders([])
        setColumnMapping({})
        setExchangeRateByCurrency({})
        setErrors([])
        setImportedCount(null)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }, 2000)
    } catch (error: any) {
      setErrors([error.message || 'Failed to import products'])
    } finally {
      setIsImporting(false)
    }
  }

  const handleClose = () => {
    if (!isImporting) {
      onOpenChange(false)
      // Reset state
      setCsvData([])
      setCsvHeaders([])
      setColumnMapping({})
      setExchangeRateByCurrency({})
      setErrors([])
      setImportedCount(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-[min(80rem,calc(100vw-2rem))] p-4 gap-3 overflow-hidden flex flex-col max-h-[90vh]">
        <DialogHeader className="space-y-1">
          <DialogTitle>Import Products from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file with product data. Map the columns below to match
            your CSV structure.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 min-h-0 overflow-auto flex-1">
          {/* File Upload */}
          <div className="space-y-1.5 shrink-0">
            <Label htmlFor="csv-file">CSV File</Label>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <input
                ref={fileInputRef}
                id="csv-file"
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="flex-1 min-w-0 text-sm file:mr-4 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplate}
                className="shrink-0"
              >
                <Download className="mr-2 h-4 w-4" />
                Download Template
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Expected columns: name, quantity, unitCost, currency (required),
              type (physical/digital), sku, description, weight, length, width,
              height, expectedMargin, notes (optional)
            </p>
          </div>

          {/* Errors */}
          {errors.length > 0 && (
            <Alert variant="destructive" className="py-2">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside space-y-0.5 text-sm">
                  {errors.map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Success Message */}
          {importedCount !== null && (
            <Alert className="py-2">
              <Check className="h-4 w-4" />
              <AlertDescription>
                Successfully imported {importedCount} product(s)!
              </AlertDescription>
            </Alert>
          )}

          {/* Column Mapping + Exchange Rates + Preview - side by side when data loaded */}
          {csvHeaders.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
              <div className="space-y-2">
                <div>
                  <Label className="text-sm">Column Mapping</Label>
                  <p className="text-xs text-muted-foreground">
                    Map CSV columns to expected fields
                  </p>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 min-w-0">
                  {EXPECTED_COLUMNS.map((column) => (
                    <div key={column} className="space-y-1">
                      <Label htmlFor={`map-${column}`} className="text-xs">
                        {column}
                        {(column === 'name' ||
                          column === 'quantity' ||
                          column === 'unitCost' ||
                          column === 'currency') && (
                          <span className="text-destructive"> *</span>
                        )}
                      </Label>
                      <Select
                        value={columnMapping[column] || ''}
                        onValueChange={(value) =>
                          setColumnMapping({
                            ...columnMapping,
                            [column]: value,
                          })
                        }
                      >
                        <SelectTrigger id={`map-${column}`} className="h-8">
                          <SelectValue placeholder="..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">None</SelectItem>
                          {csvHeaders.map((header) => (
                            <SelectItem key={header} value={header}>
                              {header}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>

                {/* Exchange Rate per Currency */}
                {currenciesInCsv.length > 0 && (
                  <div className="space-y-2 pt-1 border-t">
                    <Label className="text-sm">Exchange Rate per Currency</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {currenciesInCsv.map((curr) => {
                        const ratesForCurrency = projectRates?.filter(
                          (r) => r.fromCurrency === curr
                        )
                        return (
                          <div key={curr} className="space-y-1">
                            <Label htmlFor={`rate-${curr}`} className="text-xs">
                              {curr} to JPY
                              <span className="text-destructive"> *</span>
                            </Label>
                            <Select
                              value={exchangeRateByCurrency[curr] ?? ''}
                              onValueChange={(v) =>
                                setExchangeRateByCurrency((prev) => ({
                                  ...prev,
                                  [curr]: v as Id<'exchangeRates'>,
                                }))
                              }
                            >
                              <SelectTrigger id={`rate-${curr}`} className="h-8">
                                <SelectValue placeholder="..." />
                              </SelectTrigger>
                              <SelectContent>
                                {ratesForCurrency?.length ? (
                                  ratesForCurrency.map((r) => (
                                    <SelectItem key={r._id} value={r._id}>
                                      {r.rate.toFixed(2)} (
                                      {new Date(r.effectiveDate).toLocaleDateString()})
                                    </SelectItem>
                                  ))
                                ) : (
                                  <SelectItem value="_none" disabled>
                                    No rates - add in project first
                                  </SelectItem>
                                )}
                              </SelectContent>
                            </Select>
                            {!ratesForCurrency?.length && (
                              <p className="text-xs text-destructive">
                                Add rate for {curr} in project
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Preview */}
              {csvData.length > 0 && (
                <div className="space-y-1">
                  <Label className="text-sm">Preview ({csvData.length} rows)</Label>
                  <div className="border rounded-md overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {csvHeaders.slice(0, 5).map((header) => (
                            <TableHead key={header} className="py-1 text-xs">{header}</TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvData.slice(0, 3).map((row, index) => (
                          <TableRow key={index}>
                            {csvHeaders.slice(0, 5).map((header) => (
                              <TableCell key={header} className="py-1 text-xs">
                                {String(row[header] || '-')}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {csvData.length > 3 && (
                    <p className="text-xs text-muted-foreground">
                      First 3 of {csvData.length} rows
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-wrap gap-2">
          <Button variant="outline" onClick={handleClose} disabled={isImporting}>
            Cancel
          </Button>
          <Button
            onClick={handleImport}
            disabled={
              isImporting ||
              csvData.length === 0 ||
              importedCount !== null
            }
          >
            {isImporting ? 'Importing...' : 'Import Products'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
