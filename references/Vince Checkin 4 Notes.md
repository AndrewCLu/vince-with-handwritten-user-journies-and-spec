### Action Items & Next Steps

- [ ] Fix PWA to show home screen on opening (currently defaults to time screen)
- [ ] Prevent editing of timesheets once approved by supervisor
- [ ] Allow quarter-hour decimal increments when submitting time (e.g., 2.25 hours)
- [ ] Add column header sorting for timesheet rows (by employee name, job number, etc.)
- [ ] Implement drag-and-drop reordering for timesheet rows (three-line handle)
- [ ] Fix arrow key navigation in PWA time entry to scroll beyond screen boundaries
- [ ] Fix supervisor reject button functionality (currently doesn't appear to do anything)
- [ ] Hide certain columns from foreman view when reviewing timesheets (home base, pay class)
- [ ] Fix "Week Ending Invalid Date" issue on payroll page
- [ ] Add shift breakdowns to payroll totals section (first shift, second shift, third shift with straight time, overtime, double time for each)
- [ ] Create separate permissions for viewing vs. approving payroll
- [ ] Allow payroll to edit all time entry fields
- [ ] Implement view/edit mode toggle in payroll (default to view, then "Edit" button)
- [ ] Allow supervisor/PM to add rows when reviewing timesheets
- [ ] Investigate push notifications for timesheet kickbacks in PWA
- [ ] Add note field from payroll when kicking back timesheets
- [ ] Remove labor rates from T&M sheets
- [ ] Create company-wide equipment settings page with CRUD capabilities (admin + PM access)
- [ ] Equipment should be saved company-wide, but not rentals
- [ ] Remove hours field from subcontractors section on T&M
- [ ] Remove dollar signs from T&M "Other" section
- [ ] Change "Attach photos" to "Attach invoice" for T&M sections
- [ ] Allow photos to be attached to individual sections in T&M (labor, materials, equipment, subs, other)
- [ ] Change T&M completion wording from "Yes/No" to "Work is complete/Work is ongoing"
- [ ] Match web T&M flow to PWA T&M flow
- [ ] Fix UI overlapping issues on T&M mobile (date fields in equipment and subcontractors sections)
- [ ] Change T&M numbering prefix (currently "EX-")
- [ ] Allow customer to view PDF before signing with watermark indicating signature pending
- [ ] Make T&M sheets company-wide accessible
- [ ] Add sort functionality for T&M sheets (by customer, project, date)
- [ ] Team to conduct thorough testing with real employee data and test jobs
- [ ] Vince to test timesheet workflow, payroll, credit card expenses, job closing, and invoicing over the next 1-2 weeks
- [ ] Development team to reset data early next week for testing

### Time Sheet Entry & Workflow

**PWA Issues Fixed and Remaining:**

- Logo icon successfully updated to use "S" from Spectra logo
- Current bug: PWA defaults to time sheet page instead of home page on opening
- Decision made to restrict past timesheet editing once approved by supervisor, but allow viewing
- Decimal point functionality for quarter-hour increments needs fixing (e.g., 2.25 hours doesn't work currently)
- Arrow key navigation stops at screen edge and requires manual scrolling

**Timesheet Organization & Sorting:**

- Need ability to sort by column headers (employee name, job number) to group entries
- Also need drag-and-drop functionality with three-line handles for manual reordering
- Both sorting and dragging should work together for maximum flexibility

**PTO and Holiday Pay:**

- PTO categories should only display if employee has remaining hours
- Holiday pay should ideally be locked to actual holidays or restricted through policy

### Approval Workflow & Permissions

**Flow Clarification:**

- Foreman submits timesheet
- PM reviews and approves, with ability to make changes and add rows
- Approved timesheets go to payroll for final review
- Permissions are user-based, not role-based (users get specific permissions rather than predefined roles)

**PM Review Capabilities:**

- PM needs to see timesheets exactly as submitted with additional columns (home base, pay class)
- Hidden columns (home base, pay class) should not be visible to foreman when reviewing
- PM should be able to add rows when reviewing timesheets
- PM may need ability to undo approvals or pull back from payroll to add Saturday/Sunday hours worked after initial Friday submission

**Reject & Kickback Functionality:**

- Supervisor reject button currently not functioning properly
- Kickback should work at the timesheet level, not per employee across multiple timesheets
- When kicking back, entire timesheet (including all employees on it) should be returned to PM
- Payroll should be able to select specific rows to kick back rather than all timesheets per employee
- Need note field for payroll to explain kickback reason
- Push notifications or alerts for kickbacks would be helpful

### Payroll View & Editing

**Current Payroll View:**

- Per-employee view shows all timesheets for the week, which is correct
- "Week Ending Invalid Date" bug needs to be fixed
- Totals section at bottom of payroll view is good

**Shift Breakdown Requirements:**

- Payroll totals need to be broken down by shift (first, second, third)
- Each shift should show straight time, overtime, and double time totals separately
- This is critical to avoid missing shift differential payments

**Editing Permissions:**

- Payroll should be able to edit all time entry fields
- Consider implementing view/edit mode toggle (default to view, click "Edit" to unlock, then "Relock")
- Separate permissions needed: one for viewing payroll, another for approving payroll
- PM can have view-only access to payroll to verify 40-hour weeks without approval rights

**Adding Rows in Payroll:**

- Payroll needs ability to add rows for missed jobs or corrections
- Challenge: rows are tied to specific timesheets, so adding rows may require creating new timesheets
- Alternative solution: payroll can create new timesheet entries directly, which auto-approve

### Credit Card Expenses

**Current Implementation:**

- Workflow approved: employee submits → PM reviews → payroll approves
- PM approval is optional; can go directly to payroll
- Interface works well on mobile

**Minor UI Adjustment:**

- Consider abbreviating "Credit Card Expenses" to "CC Expenses" or "CC EXP." in navigation to maintain consistent icon width

### Daily Logs

**Current Features:**

- Customer, project, date, weather, temperature fields working well
- Subcontractor, company name, crew size fields present
- Project delays and work performed description sections included
- Photo attachment capability available

**Requested Addition:**

- Add section for manpower on-site or crew information

### T&M (Time & Materials) Sheets

**Pricing & Rate Display:**

- Remove labor rates from T&M sheets (customers shouldn't see pricing for labor)
- Equipment pricing should be shown only in photo attachments of receipts
- Remove dollar signs from "Other" section
- Generally, only material and equipment receipts should show pricing

**Equipment Management:**

- Equipment should be saved company-wide, but not rentals
- Need settings page where admin and PM can add/edit/delete company equipment
- Company vehicles should populate in dropdown for all users
- Users can still type custom entries (like rented equipment) but these shouldn't be permanently saved

**Subcontractors Section:**

- Remove hours field - only need subcontractor name and date

**Materials Section:**

- Line-by-line entry works well
- Can include vendor name, invoice number, date, unit measure, and quantity

**Photo Attachments:**

- Each section (labor, materials, equipment, subcontractors, other) should allow photo attachments
- Change "Photos" label to "Attach invoice" where appropriate
- Photos should still populate in order at end of document, organized by section
- Consider whether photos should be full-page or smaller

**Work Completion Status:**

- Change wording from "Yes/No" to "Work is complete/Work is ongoing"
- Status should appear on PDF below description of work, above labor section
- This helps distinguish between completed work vs. ongoing projects with multiple T&M sheets

**UI & Flow Issues:**

- Fix overlapping fields on mobile (date/year overlap in equipment and subcontractors sections)
- Web T&M flow should match PWA T&M flow
- Change T&M numbering prefix (currently "EX-")

**Collaboration & Access:**

- T&M sheets should be company-wide accessible
- PM can create draft T&M sheet and foreman can continue it (collaborative editing)
- Add sorting capability by customer, project, and date
- Users can upload additional documents to T&M sheets

**Signature & Distribution:**

- Customer should be able to view full PDF before signing (with watermark or clear indication that signature is still needed)
- Two signature flows: email for signature (when customer not present) and sign in app (when customer is present)
- Consider DocuSign-style signature where customer clicks to sign directly on PDF
- Watermark or clear indicator needed to prevent confusion about unsigned T&M sheets
- Auto-populate customer representatives from customer level with ability to add/remove for specific T&M
- Email recipients can include people who receive copy without signing
- Can resend emails to signers if needed
- Can add new recipients after initial distribution
- Customer reps configured at customer level automatically populate for new T&M sheets

### Customer Representatives

**Configuration:**

- Representatives are configured at customer level
- For each T&M sheet, can select which reps receive and/or sign
- Representatives auto-populate from customer level but can be customized per T&M

### Testing Plan & Next Steps

**Immediate Testing Priorities:**

- Test all math calculations to ensure pay classifications and benefits apply correctly
- Verify QuickBooks export functionality
- Test permissions system thoroughly

**Comprehensive Testing Approach:**

- Add real employee data to system
- Create test customer with test job
- Test complete timesheet workflow with multiple foremen submitting timesheets for same week
- Verify time and dollars apply correctly to jobs
- Test QuickBooks printout for accuracy
- Test credit card purchase approval flow
- Create and test T&M sheet workflow
- Test job closing process
- Test employee active/inactive status changes
- Test invoice creation (pencil copy and final copy)
