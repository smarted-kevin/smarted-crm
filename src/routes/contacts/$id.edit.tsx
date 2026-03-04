import { useEffect, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import type { OrgContactType } from '@/lib/orgContactTypes'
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
import { Switch } from '@/components/ui/switch'
import {
  ORG_CONTACT_TYPES,
  ORG_CONTACT_TYPE_LABELS,
} from '@/lib/orgContactTypes'

export const Route = createFileRoute('/contacts/$id/edit')({
  component: () => <EditContactPage />,
})

function EditContactPage() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  
  const contact = useQuery(api.contacts.getContact, {
    contactId: id as Id<'contacts'>,
  })
  const organizations = useQuery(api.organizations.listOrganizations, {})
  const updateContact = useMutation(api.contacts.updateContact)
  const addEmail = useMutation(api.contactEmails.addEmail)
  const updateEmail = useMutation(api.contactEmails.updateEmail)
  const deleteEmail = useMutation(api.contactEmails.deleteEmail)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [type, setType] = useState<OrgContactType>('school')
  const [role, setRole] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [organizationId, setOrganizationId] = useState<string>('')
  const [isPublic, setIsPublic] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (contact) {
      setFirstName(contact.firstName)
      setLastName(contact.lastName)
      setType(
        ORG_CONTACT_TYPES.includes(contact.type ?? 'school')
          ? (contact.type ?? 'school')
          : 'school'
      )
      setRole(contact.role || '')
      setPhone(contact.phone || '')
      setNotes(contact.notes || '')
      setOrganizationId(contact.organizationId || '')
      setIsPublic(contact.visibility === 'public')
    }
  }, [contact])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstName || !lastName) return

    setIsSubmitting(true)
    try {
      await updateContact({
        contactId: id as Id<'contacts'>,
        firstName,
        lastName,
        type,
        role: role || undefined,
        phone: phone || undefined,
        notes: notes || undefined,
        organizationId: organizationId
          ? (organizationId as Id<'organizations'>)
          : undefined,
        visibility: isPublic ? 'public' : 'private',
      })
      navigate({ to: `/contacts/${id}` })
    } catch (error) {
      console.error('Failed to update contact:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (contact === undefined) {
    return (
      <div className="p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-48" />
          <div className="h-96 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (contact === null) {
    return (
      <div className="p-6 lg:p-8">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="font-semibold mb-1">Contact not found</h3>
            <Link to="/contacts">
              <Button>Back to Contacts</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          to="/contacts/$id"
          params={{ id: contact._id }}
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Contact
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edit Contact</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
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

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
              />
            </div>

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

            <div className="flex gap-4">
              <Button type="submit" disabled={isSubmitting} className="flex-1">
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
              <Link to="/contacts/$id" params={{ id }}>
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
