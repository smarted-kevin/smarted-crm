import { createFileRoute, useNavigate, Link } from '@tanstack/react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { useState, useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'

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

export const Route = createFileRoute('/leads/new')({
  component: () => <NewLeadPage />,
})

function NewLeadPage() {
  const navigate = useNavigate()
  const searchParams = Route.useSearch() as { contactId?: string }

  const createLead = useMutation(api.leads.createLead)
  const contacts = useQuery(api.contacts.listContacts, {})
  const stages = useQuery(api.funnel.getStages)

  const [title, setTitle] = useState('')
  const [contactId, setContactId] = useState(searchParams.contactId || '')
  const [stageId, setStageId] = useState('')
  const [expectedValue, setExpectedValue] = useState('')
  const [expectedCloseDate, setExpectedCloseDate] = useState('')
  const [probability, setProbability] = useState('50')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Set first stage as default when stages load
  useEffect(() => {
    if (stages && stages.length > 0 && !stageId) {
      setStageId(stages[0]._id)
    }
  }, [stages, stageId])

  // Auto-generate title from contact name
  useEffect(() => {
    if (contactId && contacts) {
      const contact = contacts.find((c) => c._id === contactId)
      if (contact && !title) {
        setTitle(
          `${contact.firstName} ${contact.lastName} - ${contact.organizationName || 'New Opportunity'}`
        )
      }
    }
  }, [contactId, contacts, title])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title || !contactId || !stageId) return

    setIsSubmitting(true)
    try {
      const leadId = await createLead({
        title,
        contactId: contactId as any,
        stageId: stageId as any,
        expectedValue: expectedValue ? parseFloat(expectedValue) : undefined,
        expectedCloseDate: expectedCloseDate || undefined,
        probability: probability ? parseInt(probability) : undefined,
        notes: notes || undefined,
      })
      navigate({ to: `/leads/${leadId}` })
    } catch (error) {
      console.error('Failed to create lead:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          to="/leads"
          className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Leads
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Lead</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Contact */}
            <div className="space-y-2">
              <Label htmlFor="contact">Contact *</Label>
              <Select value={contactId} onValueChange={setContactId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a contact" />
                </SelectTrigger>
                <SelectContent>
                  {contacts?.map((contact) => (
                    <SelectItem key={contact._id} value={contact._id}>
                      {contact.firstName} {contact.lastName}
                      {contact.organizationName && ` - ${contact.organizationName}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title">Lead Title *</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Software Implementation - Acme School"
                required
              />
            </div>

            {/* Stage */}
            <div className="space-y-2">
              <Label htmlFor="stage">Initial Stage *</Label>
              <Select value={stageId} onValueChange={setStageId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select stage" />
                </SelectTrigger>
                <SelectContent>
                  {stages?.map((stage) => (
                    <SelectItem key={stage._id} value={stage._id}>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        {stage.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Value & Probability */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="expectedValue">Expected Value ($)</Label>
                <Input
                  id="expectedValue"
                  type="number"
                  min="0"
                  step="0.01"
                  value={expectedValue}
                  onChange={(e) => setExpectedValue(e.target.value)}
                  placeholder="10000"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="probability">Probability (%)</Label>
                <Input
                  id="probability"
                  type="number"
                  min="0"
                  max="100"
                  value={probability}
                  onChange={(e) => setProbability(e.target.value)}
                />
              </div>
            </div>

            {/* Expected Close Date */}
            <div className="space-y-2">
              <Label htmlFor="expectedCloseDate">Expected Close Date</Label>
              <Input
                id="expectedCloseDate"
                type="date"
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
              />
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Any additional details about this opportunity..."
              />
            </div>

            {/* Submit */}
            <div className="flex gap-4">
              <Button
                type="submit"
                disabled={isSubmitting || !contactId || !stageId}
                className="flex-1"
              >
                {isSubmitting ? 'Creating...' : 'Create Lead'}
              </Button>
              <Link to="/leads">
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
