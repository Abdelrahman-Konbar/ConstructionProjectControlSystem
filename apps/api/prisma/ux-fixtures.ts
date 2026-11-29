import { ApprovalDecision, PrismaClient, ProjectRole, SystemRole } from '@prisma/client'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { AuditService } from '../src/common/audit.service'
import { CoreService } from '../src/core/core.service'
import { ProcurementService } from '../src/procurement/procurement.service'

const url = process.env.MASAR_DEMO_DATABASE_URL
const session = process.env.MASAR_UX_SESSION
if (process.env.MASAR_UX_CREATE_FIXTURES !== 'study-only' || !url || !session || !/^[A-Za-z0-9_-]{1,24}$/.test(session)) throw new Error('Explicit study-only opt-in, demo URL and anonymous session code required')
const target = new URL(url)
if (!['postgres:', 'postgresql:'].includes(target.protocol) || target.hostname !== '127.0.0.1' || target.port !== '55440' || target.pathname !== '/masar_demo' || target.username !== 'masar_demo') throw new Error('Refusing non-demo database')
const prisma = new PrismaClient({ datasources: { db: { url } } })

async function main() {
  const [db] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
  if (db.name !== 'masar_demo') throw new Error('Refusing non-demo database')
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: 'masar-demo' } })
  const projectCode = `UX-${session}`
  if (await prisma.project.findUnique({ where: { companyId_code: { companyId: company.id, code: projectCode } } })) throw new Error('Session already exists; use a new anonymous session code. No records were deleted.')
  const roles = [SystemRole.SITE_ENGINEER, SystemRole.PROJECT_MANAGER, SystemRole.PROCUREMENT, SystemRole.STOREKEEPER, SystemRole.FINANCE] as const
  const actors = new Map<SystemRole, { id: string; companyId: string; email: string; role: SystemRole }>()
  for (const role of roles) {
    const email = `${role.toLowerCase()}@masar-demo.test`
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: { where: { companyId: company.id, role, status: 'ACTIVE' } } } })
    if (!user.memberships.length || user.status !== 'ACTIVE') throw new Error(`Active demo role missing: ${role}`)
    actors.set(role, { id: user.id, companyId: company.id, email, role })
  }
  const actor = (role: SystemRole) => actors.get(role)!
  const suppliers = await prisma.supplier.findMany({ where: { companyId: company.id, code: { in: ['SUP-1', 'SUP-2'] } }, orderBy: { code: 'asc' } })
  if (suppliers.length !== 2) throw new Error('Demo suppliers missing')
  const project = await prisma.project.create({ data: { companyId: company.id, code: projectCode, name: `UX Study ${session}`, status: 'ACTIVE', members: { create: roles.map((role) => ({ userId: actor(role).id, role: role as ProjectRole })) } } })
  const site = await prisma.site.create({ data: { companyId: company.id, projectId: project.id, code: 'MAIN', name: 'Study site' } })
  const cost = await prisma.costCode.create({ data: { companyId: company.id, projectId: project.id, code: 'CIVIL', name: 'Civil works' } })
  const audit = new AuditService(prisma as never)
  const core = new CoreService(prisma as never, audit)
  const procurement = new ProcurementService(prisma as never, audit)
  const pending = await core.createMaterialRequest(actor(SystemRole.SITE_ENGINEER), project.id, { purpose: `UX ${session} - approval`, siteId: site.id, items: [{ description: 'Formwork panels', unit: 'ea', requestedQuantity: 10, costCodeId: cost.id }] })
  await core.submitMaterialRequest(actor(SystemRole.SITE_ENGINEER), pending.id)
  const createOpenRfq = async (title: string) => {
    await new Promise((done) => setTimeout(done, 10))
    const rfq = await procurement.createRfq(actor(SystemRole.PROCUREMENT), project.id, { title, items: [{ description: 'Concrete blocks', unit: 'ea', quantity: 10, costCodeId: cost.id }], supplierIds: suppliers.map((supplier) => supplier.id) })
    await procurement.issueRfq(actor(SystemRole.PROCUREMENT), rfq.id)
    const quotes = []
    for (const [index, supplier] of suppliers.entries()) quotes.push(await procurement.createQuote(actor(SystemRole.PROCUREMENT), rfq.id, { supplierId: supplier.id, quoteNumber: `UX-${session}-${title.endsWith('receiving') ? 'R' : 'C'}-${index}`, taxRate: 0, deliveryDays: index ? 9 : 5, items: [{ rfqItemId: rfq.items[0].id, quantity: 10, unitRate: index ? 110 : 100 }] }))
    return { rfq, quotes }
  }
  const comparison = await createOpenRfq(`UX ${session} - comparison`)
  const receiving = await createOpenRfq(`UX ${session} - receiving`)
  await procurement.award(actor(SystemRole.PROCUREMENT), receiving.rfq.id, { quoteId: receiving.quotes[0].id })
  const po = await procurement.createPurchaseOrder(actor(SystemRole.PROCUREMENT), receiving.rfq.id)
  await procurement.submitPurchaseOrder(actor(SystemRole.PROCUREMENT), po.id)
  const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'PurchaseOrder', entityId: po.id } })
  await core.decision(actor(SystemRole.PROJECT_MANAGER), approval.id, { decision: ApprovalDecision.APPROVE })
  await procurement.issuePurchaseOrder(actor(SystemRole.PROCUREMENT), po.id)
  const expense = await procurement.createExpense(actor(SystemRole.SITE_ENGINEER), project.id, { siteId: site.id, costCodeId: cost.id, category: 'Equipment', description: `UX ${session} - expense`, amount: 100, taxAmount: 15, expenseDate: '2026-11-15', payee: 'Demo vendor' })
  await procurement.submitExpense(actor(SystemRole.SITE_ENGINEER), expense.id)
  const output = resolve('..', '..', 'ux-research-output')
  await mkdir(output, { recursive: true })
  const manifest = { session_id: session, project_id: project.id, project_code: projectCode, pending_request_id: pending.id, comparison_rfq_id: comparison.rfq.id, eligible_supplier_id: suppliers[0].id, purchase_order_id: po.id, expense_id: expense.id, cost_code: cost.code, receipt_ordered_quantity: 10, intended_receipt_quantity: 4, expected_remaining_quantity: 6 }
  await writeFile(resolve(output, `${session}-fixtures.json`), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 })
  console.log(`Created separate synthetic study project ${projectCode}; fixture manifest saved in ux-research-output.`)
}
main().catch((error) => { console.error(error.message); process.exitCode = 1 }).finally(() => prisma.$disconnect())
