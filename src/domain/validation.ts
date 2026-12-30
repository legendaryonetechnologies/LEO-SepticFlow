import { z } from 'zod'

export const serviceSiteSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  customerName: z.string().trim().min(2, 'Customer name is required').max(120),
  siteLabel: z.string().trim().min(2, 'Site label is required').max(120),
  requestType: z.enum([
    'Routine Cleaning',
    'Scheduled De-sludging',
    'Follow-up Visit',
    'Commercial Contract',
    'Urgent Slot Request',
  ]),
  contactAlias: z
    .string()
    .trim()
    .min(3, 'Contact alias is required (e.g., Facility Desk / +91-90000-00000)')
    .max(80),
  accessWindow: z.string().trim().min(2, 'Access window is required').max(80),
  capacityBand: z.string().trim().min(1, 'Capacity band is required').max(50),
  serviceNotes: z.string().trim().max(600),
  status: z.enum(['active', 'pending_review', 'on_hold', 'archived']),
})

export const bookingSchema = z
  .object({
    branchId: z.string().min(1, 'Branch is required'),
    siteId: z.string().min(1, 'Select a service site'),
    serviceCategory: z.enum([
      'Residential Tank Visit',
      'Commercial Tank Visit',
      'Community Block Visit',
      'Institutional Block Visit',
      'Scheduled Contract Visit',
    ]),
    chargeBasis: z.enum(['Per Load', 'Per 1,000 L', 'Flat Visit', 'Per Hour']),
    quantity: z.coerce.number().positive('Quantity must be greater than 0').max(1000),
    unitRate: z.coerce.number().min(0, 'Rate cannot be negative').max(500000),
    discountAmount: z.coerce.number().min(0, 'Discount cannot be negative').max(500000),
    taxRatePercent: z.coerce.number().min(0, 'Tax % cannot be negative').max(40),
    plannedStart: z.string().min(1, 'Start date/time is required'),
    plannedEnd: z.string().min(1, 'End date/time is required'),
    quoteApproval: z.enum(['draft', 'pending', 'approved', 'rejected']),
    notes: z.string().trim().max(600),
  })
  .refine(
    (data) => new Date(data.plannedEnd).getTime() > new Date(data.plannedStart).getTime(),
    {
      message: 'Planned end must be after planned start',
      path: ['plannedEnd'],
    }
  )

export const rosterSchema = z
  .object({
    branchId: z.string().min(1, 'Branch is required'),
    vehicleId: z.string().min(1, 'Select a vehicle'),
    crewNames: z.array(z.string().min(1)).min(1, 'Assign at least one crew member'),
    shift: z.enum([
      'Morning (06:00–12:00)',
      'Afternoon (12:00–18:00)',
      'Evening (18:00–22:00)',
      'Full Day (08:00–17:00)',
    ]),
    bookingId: z.string().optional(),
    startTime: z.string().min(1, 'Start time is required'),
    endTime: z.string().min(1, 'End time is required'),
    maintenanceHold: z.boolean(),
    holdReason: z.string().trim().max(240).optional(),
    notes: z.string().trim().max(400),
  })
  .refine(
    (data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(),
    {
      message: 'End time must be after start time',
      path: ['endTime'],
    }
  )

export const workRecordSchema = z
  .object({
    bookingId: z.string().min(1, 'Select a booking'),
    vehicleId: z.string().min(1, 'Select a vehicle'),
    crewNames: z.array(z.string().min(1)).min(1, 'Crew is required'),
    actualStart: z.string().min(1, 'Actual start time is required'),
    actualEnd: z.string().min(1, 'Actual end time is required'),
    enteredQuantity: z.coerce.number().positive('Entered quantity must be positive').max(500),
    quantityUnit: z.string().trim().min(1, 'Unit is required').max(30),
    observation: z.string().trim().min(3, 'Enter an administrative observation').max(600),
    completionNote: z.string().trim().min(3, 'Enter a completion note').max(600),
    exceptionStatus: z.enum([
      'none',
      'minor_delay',
      'access_blocked',
      'quantity_mismatch',
      'doc_missing',
      'requires_review',
    ]),
    exceptionDetail: z.string().trim().max(300).optional(),
  })
  .refine(
    (data) => new Date(data.actualEnd).getTime() > new Date(data.actualStart).getTime(),
    {
      message: 'Actual end must be after actual start',
      path: ['actualEnd'],
    }
  )

export const disposalSchema = z.object({
  workRecordId: z.string().min(1, 'Select a service work record'),
  disposalLocationLabel: z.string().trim().min(2, 'Disposal location label is required').max(120),
  receiptReference: z.string().trim().min(2, 'Receipt/reference number is required').max(80),
  recordedQuantity: z.coerce.number().positive('Recorded quantity must be positive').max(500),
  quantityUnit: z.string().trim().min(1, 'Unit is required').max(30),
  disposalDate: z.string().min(1, 'Disposal date is required'),
  staffAlias: z.string().trim().min(2, 'Staff alias is required').max(80),
  reviewStatus: z.enum(['missing', 'pending_review', 'reviewed', 'discrepancy', 'archived']),
  discrepancyNote: z.string().trim().max(400).optional(),
})

export const paymentSchema = z.object({
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  method: z.enum(['Cash Demo', 'Bank Transfer Demo', 'UPI Demo', 'Cheque Demo', 'Deposit Applied']),
  reference: z.string().trim().min(2, 'Payment reference is required').max(80),
  date: z.string().min(1, 'Payment date is required'),
  note: z.string().trim().max(240).optional(),
})
