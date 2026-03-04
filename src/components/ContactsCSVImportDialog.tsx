import { useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { AlertCircle, Check } from 'lucide-react'
import Papa from 'papaparse'

import type { Id } from '~/convex/_generated/dataModel'
import { api } from '~/convex/_generated/api'
import type { OrgContactType } from '@/lib/orgContactTypes'
import { ORG_CONTACT_TYPES } from '@/lib/orgContactTypes'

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

interface ContactsCSVImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const EXPECTED_COLUMNS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'role',
  'organization',
  'type',
  'notes',
] as const

type ColumnMapping = {
  [K in (typeof EXPECTED_COLUMNS)[number]]?: string
}

// Simple email validation
function isValidEmail(value: string): boolean {
  if (!value || typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

export function ContactsCSVImportDialog({
  open,
  onOpenChange,
}: ContactsCSVImportDialogProps) {
  const importContacts = useMutation(api.contacts.importContactsFromCSV)
  const organizations = useQuery(api.organizations.listOrganizations, {})
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [csvData, setCsvData] = useState<any[]>([])
  const [csvHeaders, setCsvHeaders] = useState<string[]>([])
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({})
  const [errors, setErrors] = useState<string[]>([])
  const [isImporting, setIsImporting] = useState(false)
  const [importedCount, setImportedCount] = useState<number | null>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setErrors(
            results.errors.map((err) => `Row ${err.row}: ${err.message}`)
          )
          return
        }

        const data = results.data as any[]
        const headers = Object.keys(data[0] || {})

        setCsvHeaders(headers)
        setCsvData(data)
        setErrors([])
        setImportedCount(null)

        // Auto-map columns - support common variations
        const autoMapping: ColumnMapping = {}
        const variations: Record<string, string[]> = {
          firstName: ['firstname', 'first_name', 'first name', 'given name', 'name', 'full name'],
          lastName: ['lastname', 'last_name', 'last name', 'surname', 'family name'],
          email: ['e-mail', 'email address', 'mail'],
          phone: ['phone number', 'telephone', 'mobile', 'cell'],
          role: ['title', 'job title', 'position'],
          organization: ['organization', 'org', 'company', 'organisation'],
          type: ['contact type', 'category'],
          notes: ['note', 'comments', 'remarks'],
        }

        headers.forEach((header) => {
          const lowerHeader = header.toLowerCase().trim().replace(/\s+/g, '_')
          EXPECTED_COLUMNS.forEach((expected) => {
            const normExpected = expected.replace(/\s+/g, '_')
            const matches =
              lowerHeader === normExpected ||
              lowerHeader === expected ||
              variations[expected]?.some(
                (v) => lowerHeader === v.toLowerCase().replace(/\s+/g, '_')
              )
            if (matches) {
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

  const validateMapping = (): string[] => {
    const validationErrors: string[] = []

    if (!columnMapping.firstName && !columnMapping.lastName) {
      validationErrors.push('First name or last name column is required (or map "name" to first name for full name)')
    }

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
      const orgByName = new Map(
        (organizations ?? []).map((org) => [
          org.name.toLowerCase().trim(),
          org._id,
        ])
      )

      const parsedContacts = csvData.map((row) => {
        const getValue = (key: keyof ColumnMapping) => {
          const mappedColumn = columnMapping[key]
          if (!mappedColumn) return undefined
          const value = row[mappedColumn]
          return value === '' || value === null || value === undefined
            ? undefined
            : value
        }

        let firstName = String(getValue('firstName') || '').trim()
        let lastName = String(getValue('lastName') || '').trim()

        // If we have a combined "name" column (mapped to firstName or lastName), split it
        const nameVal = getValue('firstName') || getValue('lastName')
        if (nameVal && (!firstName || !lastName)) {
          const parts = String(nameVal).trim().split(/\s+/)
          if (parts.length >= 2) {
            firstName = firstName || parts[0]
            lastName = lastName || parts.slice(1).join(' ')
          } else if (parts.length === 1) {
            firstName = firstName || parts[0] || 'Unknown'
          }
        }

        const rawType = getValue('type')
          ? String(getValue('type')).toLowerCase().trim().replace(/\s+/g, '_')
          : undefined
        const type: OrgContactType | undefined = ORG_CONTACT_TYPES.includes(
          rawType as OrgContactType
        )
          ? (rawType as OrgContactType)
          : undefined

        const orgName = getValue('organization')
          ? String(getValue('organization')).trim()
          : undefined
        const organizationId = orgName
          ? orgByName.get(orgName.toLowerCase())
          : undefined

        const emailVal = getValue('email')
          ? String(getValue('email')).trim()
          : undefined

        const emails =
          emailVal && isValidEmail(emailVal)
            ? [{ email: emailVal, isPrimary: true, label: 'work' as const }]
            : undefined

        return {
          firstName: firstName || 'Unknown',
          lastName: lastName || '',
          type,
          role: getValue('role') ? String(getValue('role')).trim() : undefined,
          phone: getValue('phone') ? String(getValue('phone')).trim() : undefined,
          notes: getValue('notes') ? String(getValue('notes')).trim() : undefined,
          organizationId,
          visibility: 'public' as const,
          emails,
        }
      })

      // Validate contacts
      const contactErrors: string[] = []
      parsedContacts.forEach((contact, index) => {
        if (!contact.firstName?.trim()) {
          contactErrors.push(`Row ${index + 2}: First name is required`)
        }
      })

      if (contactErrors.length > 0) {
        setErrors(contactErrors)
        setIsImporting(false)
        return
      }

      const contactIds = await importContacts({
        contacts: parsedContacts,
      })

      setImportedCount(contactIds.length)
      setTimeout(() => {
        onOpenChange(false)
        setCsvData([])
        setCsvHeaders([])
        setColumnMapping({})
        setErrors([])
        setImportedCount(null)
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      }, 2000)
    } catch (error: any) {
      setErrors([error.message || 'Failed to import contacts'])
    } finally {
      setIsImporting(false)
    }
  }

  const handleClose = () => {
    if (!isImporting) {
      onOpenChange(false)
      setCsvData([])
      setCsvHeaders([])
      setColumnMapping({})
      setErrors([])
      setImportedCount(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Contacts from CSV</DialogTitle>
          <DialogDescription>
            Upload a CSV file with contact data. Map the columns below to match
            your CSV structure.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* File Upload */}
          <div className="space-y-2">
            <Label htmlFor="contacts-csv-file">CSV File</Label>
            <input
              ref={fileInputRef}
              id="contacts-csv-file"
              type="file"
              accept=".csv"
              onChange={handleFileSelect}
              className="w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            <p className="text-xs text-muted-foreground">
              Required: firstName, lastName. Optional: email, phone, role,
              organization, type (school/vendor/business_partner/logistics),
              notes. Organization names will be matched to existing
              organizations.
            </p>
          </div>

          {/* Errors */}
          {errors.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside space-y-1">
                  {errors.map((error, index) => (
                    <li key={index}>{error}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {/* Success Message */}
          {importedCount !== null && (
            <Alert>
              <Check className="h-4 w-4" />
              <AlertDescription>
                Successfully imported {importedCount} contact(s)!
              </AlertDescription>
            </Alert>
          )}

          {/* Column Mapping */}
          {csvHeaders.length > 0 && (
            <div className="space-y-4">
              <div>
                <Label>Column Mapping</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Map your CSV columns to the expected fields
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {EXPECTED_COLUMNS.map((column) => (
                  <div key={column} className="space-y-2">
                    <Label htmlFor={`contacts-map-${column}`}>
                      {column}
                      {(column === 'firstName' || column === 'lastName') && (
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
                      <SelectTrigger id={`contacts-map-${column}`}>
                        <SelectValue placeholder="Select column..." />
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
            </div>
          )}

          {/* Preview */}
          {csvData.length > 0 && (
            <div className="space-y-2">
              <Label>Preview ({csvData.length} rows)</Label>
              <div className="border rounded-md max-h-64 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {csvHeaders.slice(0, 6).map((header) => (
                        <TableHead key={header}>{header}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {csvData.slice(0, 5).map((row, index) => (
                      <TableRow key={index}>
                        {csvHeaders.slice(0, 6).map((header) => (
                          <TableCell key={header}>
                            {String(row[header] ?? '-')}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {csvData.length > 5 && (
                <p className="text-xs text-muted-foreground">
                  Showing first 5 rows of {csvData.length} total
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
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
            {isImporting ? 'Importing...' : 'Import Contacts'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
