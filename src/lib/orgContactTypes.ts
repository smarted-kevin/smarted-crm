// Shared organization and contact types (must match convex schema)
export const ORG_CONTACT_TYPES = [
  'school',
  'vendor',
  'business_partner',
  'logistics',
] as const

export type OrgContactType = (typeof ORG_CONTACT_TYPES)[number]

export const ORG_CONTACT_TYPE_LABELS: Record<OrgContactType, string> = {
  school: 'School',
  vendor: 'Vendor',
  business_partner: 'Business Partner',
  logistics: 'Logistics',
}

export function formatOrgContactType(type: string): string {
  return ORG_CONTACT_TYPE_LABELS[type as OrgContactType] ?? type
}
