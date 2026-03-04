import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import type { OrgContactType } from '@/lib/orgContactTypes'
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
import { Switch } from '@/components/ui/switch'
import {
  ORG_CONTACT_TYPES,
  ORG_CONTACT_TYPE_LABELS,
} from '@/lib/orgContactTypes'

export const Route = createFileRoute('/contacts/new')({
  component: () => <NewContactPage />,
})

function NewContactPage() {
  const navigate = useNavigate()
  const createContact = useMutation(api.contacts.createContact)
  const organizations = useQuery(api.organizations.listOrganizations, {})

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [type, setType] = useState<OrgContactType>('school')
  const [role, setRole] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [organizationId, setOrganizationId] = useState<string>('')
  const [isPublic, setIsPublic] = useState(true)
  const [emails, setEmails] = useState<
    Array<{ email: string; label: string; isPrimary: boolean }>
  >([{ email: '', label: 'work', isPrimary: true }])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const addEmail = () => {
    setEmails([...emails, { email: '', label: 'work', isPrimary: false }])
  }

  const removeEmail = (index: number) => {
    const newEmails = emails.filter((_, i) => i !== index)
    // Ensure at least one email is primary
    if (newEmails.length > 0 && !newEmails.some((e) => e.isPrimary)) {
      newEmails[0].isPrimary = true
    }
    setEmails(newEmails)
  }

  const updateEmail = (
    index: number,
    field: 'email' | 'label' | 'isPrimary',
    value: string | boolean
  ) => {
    const newEmails = [...emails]
    if (field === 'isPrimary' && value === true) {
      // Unset other primaries
      newEmails.forEach((e, i) => {
        e.isPrimary = i === index
      })
    } else {
      ;(newEmails[index] as any)[field] = value
    }
    setEmails(newEmails)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName || !lastName) return

    setIsSubmitting(true)
    try {
      const validEmails = emails.filter((e) => e.email.trim())
      const contactId = await createContact({
        firstName,
        lastName,
        type,
        role: role || undefined,
        phone: phone || undefined,
        notes: notes || undefined,
        organizationId: organizationId
          ? (organizationId as any)
          : undefined,
        visibility: isPublic ? 'public' : 'private',
        emails: validEmails.length > 0 ? validEmails : undefined,
      })
      navigate({ to: `/contacts/${contactId}` })
    } catch (error) {
      console.error('Failed to create contact:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          to="/contacts"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Contacts
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Contact</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name *</Label>
                <Input
                  id="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name *</Label>
                <Input
                  id="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Contact Type</Label>
                <Select
                  value={type}
                  onValueChange={(v) => setType(v as OrgContactType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORG_CONTACT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ORG_CONTACT_TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Input
                  id="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g., Teacher, Admin, Manager"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="organization">Organization</Label>
              <Select
                value={organizationId || 'none'}
                onValueChange={(v) => setOrganizationId(v === 'none' ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select organization" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {organizations?.map((org) => (
                    <SelectItem key={org._id} value={org._id}>
                      {org.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Emails */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Email Addresses</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEmail}
                >
                  <Plus className="mr-2 h-3 w-3" />
                  Add Email
                </Button>
              </div>
              {emails.map((email, index) => (
                <div key={index} className="flex gap-2 items-start">
                  <Input
                    type="email"
                    placeholder="email@example.com"
                    value={email.email}
                    onChange={(e) => updateEmail(index, 'email', e.target.value)}
                    className="flex-1"
                  />
                  <Select
                    value={email.label}
                    onValueChange={(v) => updateEmail(index, 'label', v)}
                  >
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="work">Work</SelectItem>
                      <SelectItem value="personal">Personal</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant={email.isPrimary ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => updateEmail(index, 'isPrimary', true)}
                  >
                    Primary
                  </Button>
                  {emails.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeEmail(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

            {/* Visibility */}
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <Label htmlFor="public" className="font-medium">
                  Public Contact
                </Label>
                <p className="text-sm text-muted-foreground">
                  {isPublic
                    ? 'All team members can view this contact'
                    : 'Only you can view this contact'}
                </p>
              </div>
              <Switch
                id="public"
                checked={isPublic}
                onCheckedChange={setIsPublic}
              />
            </div>

            {/* Submit */}
            <div className="flex gap-4">
              <Button type="submit" disabled={isSubmitting} className="flex-1">
                {isSubmitting ? 'Creating...' : 'Create Contact'}
              </Button>
              <Link to="/contacts">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
