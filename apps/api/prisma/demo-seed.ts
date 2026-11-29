import { ApprovalDecision, PrismaClient, ProjectRole, SystemRole, type User } from '@prisma/client'
import bcrypt from 'bcrypt'
import { CoreService } from '../src/core/core.service'
import { ProcurementService } from '../src/procurement/procurement.service'
import { AuditService } from '../src/common/audit.service'
import { OperationsService } from '../src/operations/operations.service'
import { DocumentStorageService } from '../src/operations/document-storage.service'

// The optional cloud seed is restricted again by the Neon project ID before writes.
const raw = process.env.MASAR_DEMO_DATABASE_URL
const password = process.env.MASAR_DEMO_USER_PASSWORD
const previewProjectId = 'green-math-82269654'
const preview = process.env.MASAR_PREVIEW_SEED_PROJECT === previewProjectId
if (!raw || !password || password.length < 12) throw new Error('Set MASAR_DEMO_DATABASE_URL and a demo-only MASAR_DEMO_USER_PASSWORD of at least 12 characters')
const target = new URL(raw)
if (!['postgres:', 'postgresql:'].includes(target.protocol) || (preview
  ? !target.hostname.endsWith('.neon.tech')
  : target.hostname !== '127.0.0.1' || target.port !== '55440' || target.pathname !== '/masar_demo')) throw new Error('Refusing to seed a non-demo database')
const prisma = new PrismaClient({ datasources: { db: { url: raw } } })

async function main() {
  const [database] = await prisma.$queryRaw<Array<{ name: string; project: string | null }>>`SELECT current_database() AS name, current_setting('neon.project_id', true) AS project`
  if (preview ? database.project !== previewProjectId : database.name !== 'masar_demo') throw new Error('Refusing non-demo database')
  const company = await prisma.company.upsert({ where: { slug: 'masar-demo' }, update: {}, create: { name: 'MASAR Demonstration Construction', slug: 'masar-demo' } })
  const hash = await bcrypt.hash(password!, 12)
  const roles = [SystemRole.ADMIN, SystemRole.PROJECT_MANAGER, SystemRole.SITE_ENGINEER, SystemRole.PROCUREMENT, SystemRole.FINANCE, SystemRole.QUANTITY_SURVEYOR, SystemRole.STOREKEEPER] as const
  const users: Array<{ user: User; role: SystemRole }> = []
  for (const role of roles) {
    const email = `${role.toLowerCase()}@masar-demo.test`
    // Preserve a separately reset admin password when demo:start re-runs this seed.
    const user = await prisma.user.upsert({ where: { email }, update: role === SystemRole.ADMIN ? { status: 'ACTIVE' } : { passwordHash: hash, status: 'ACTIVE' }, create: { email, name: `Demo ${role.replaceAll('_', ' ')}`, passwordHash: hash } })
    await prisma.companyMembership.upsert({ where: { companyId_userId: { companyId: company.id, userId: user.id } }, update: { role, status: 'ACTIVE' }, create: { companyId: company.id, userId: user.id, role } })
    users.push({ user, role })
  }
  for (const [code, name] of [['DEMO-01', 'Demo residential project'], ['DEMO-02', 'Demo logistics project']]) {
    const project = await prisma.project.upsert({ where: { companyId_code: { companyId: company.id, code } }, update: { contractValue: 150000, budgetValue: 100000 }, create: { companyId: company.id, code, name, status: 'ACTIVE', contractValue: 150000, budgetValue: 100000 } })
    await prisma.site.upsert({ where: { projectId_code: { projectId: project.id, code: 'MAIN' } }, update: {}, create: { companyId: company.id, projectId: project.id, code: 'MAIN', name: 'Main site' } })
    for (const { user, role } of users) if (role !== SystemRole.ADMIN) await prisma.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: user.id } }, update: {}, create: { projectId: project.id, userId: user.id, role: role as ProjectRole } })
    const costCode = await prisma.costCode.upsert({ where: { companyId_projectId_code: { companyId: company.id, projectId: project.id, code: 'CIVIL' } }, update: {}, create: { companyId: company.id, projectId: project.id, code: 'CIVIL', name: 'Civil works' } })
    const boq = await prisma.boq.upsert({ where: { projectId_name: { projectId: project.id, name: 'Demo BOQ' } }, update: {}, create: { companyId: company.id, projectId: project.id, name: 'Demo BOQ' } })
    const creator = users.find(({ role }) => role === SystemRole.QUANTITY_SURVEYOR)!.user
    const version = await prisma.boqVersion.upsert({ where: { boqId_version: { boqId: boq.id, version: 1 } }, update: {}, create: { companyId: company.id, projectId: project.id, boqId: boq.id, version: 1, status: 'ACTIVE', createdById: creator.id } })
    for (const [itemCode, description] of [['01', 'Demo reinforced concrete'], ['02', 'Demo masonry work']]) await prisma.boqItem.upsert({ where: { boqVersionId_code: { boqVersionId: version.id, code: itemCode } }, update: {}, create: { companyId: company.id, projectId: project.id, boqVersionId: version.id, code: itemCode, description, unit: 'm3', contractQuantity: 100, contractRate: 250, contractValue: 25000, costCodeId: costCode.id } })
    const budget = await prisma.budget.upsert({ where: { projectId_version: { projectId: project.id, version: 1 } }, update: {}, create: { companyId: company.id, projectId: project.id, name: 'Demo baseline', status: 'ACTIVE' } })
    await prisma.budgetLine.upsert({ where: { budgetId_costCodeId: { budgetId: budget.id, costCodeId: costCode.id } }, update: {}, create: { companyId: company.id, projectId: project.id, budgetId: budget.id, costCodeId: costCode.id, original: 100000, revised: 100000 } })
  }
  for (const [code, name] of [['SUP-1', 'Demo steel supplier'], ['SUP-2', 'Demo materials supplier'], ['SUP-3', 'Demo equipment supplier']]) await prisma.supplier.upsert({ where: { companyId_code: { companyId: company.id, code } }, update: {}, create: { companyId: company.id, code, name } })
  // A deliberately unassigned project makes access-boundary checks repeatable.
  await prisma.project.upsert({ where: { companyId_code: { companyId: company.id, code: 'DEMO-RESTRICTED' } }, update: {}, create: { companyId: company.id, code: 'DEMO-RESTRICTED', name: 'Demo restricted project', status: 'ACTIVE' } })
  // Run the normal domain services so status transitions and audit history have
  // the same semantics as interactive transactions. A partially created story
  // is never silently treated as a complete seed.
  const purpose = 'DEMO STORY - concrete package'
  const existing = await prisma.materialRequest.findFirst({ where: { companyId: company.id, purpose } })
  if (existing) {
    const complete = await prisma.expense.findFirst({ where: { companyId: company.id, description: 'DEMO STORY - posted site equipment', status: 'POSTED' } })
    if (!complete) throw new Error('The demo story is incomplete. Reset only the disposable demo database before retrying.')
  } else {
    const project = await prisma.project.findUniqueOrThrow({ where: { companyId_code: { companyId: company.id, code: 'DEMO-01' } } })
    const site = await prisma.site.findUniqueOrThrow({ where: { projectId_code: { projectId: project.id, code: 'MAIN' } } })
    const costCode = await prisma.costCode.findUniqueOrThrow({ where: { companyId_projectId_code: { companyId: company.id, projectId: project.id, code: 'CIVIL' } } })
    const suppliers = await prisma.supplier.findMany({ where: { companyId: company.id, code: { in: ['SUP-1', 'SUP-2'] } }, orderBy: { code: 'asc' } })
    if (suppliers.length !== 2) throw new Error('Demo story requires two suppliers')
    const actor = (role: SystemRole) => {
      const entry = users.find((item) => item.role === role)!
      return { id: entry.user.id, email: entry.user.email, companyId: company.id, role }
    }
    const audit = new AuditService(prisma as never)
    const core = new CoreService(prisma as never, audit)
    const procurement = new ProcurementService(prisma as never, audit)
    const siteEngineer = actor(SystemRole.SITE_ENGINEER)
    const manager = actor(SystemRole.PROJECT_MANAGER)
    const buyer = actor(SystemRole.PROCUREMENT)
    const storekeeper = actor(SystemRole.STOREKEEPER)
    const finance = actor(SystemRole.FINANCE)
    const request = await core.createMaterialRequest(siteEngineer, project.id, { purpose, siteId: site.id, items: [{ description: 'Ready-mix concrete for foundation pours', unit: 'm3', requestedQuantity: 40, costCodeId: costCode.id }] })
    await core.submitMaterialRequest(siteEngineer, request.id)
    const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'MaterialRequest', entityId: request.id } })
    await core.decision(manager, approval.id, { decision: ApprovalDecision.APPROVE, comment: 'Foundation works approved for procurement' })
    const rfq = await procurement.createRfq(buyer, project.id, { title: 'DEMO STORY - foundation concrete quotations', sourceMaterialRequestId: request.id, items: [{ description: 'Ready-mix concrete for foundation pours', unit: 'm3', quantity: 40, materialRequestItemId: request.items[0].id, costCodeId: costCode.id }], supplierIds: suppliers.map((supplier) => supplier.id) })
    await procurement.issueRfq(buyer, rfq.id)
    const quotes = []
    for (const [index, supplier] of suppliers.entries()) quotes.push(await procurement.createQuote(buyer, rfq.id, { supplierId: supplier.id, quoteNumber: `DEMO-QUOTE-0${index + 1}`, taxRate: 0, deliveryDays: index ? 12 : 7, items: [{ rfqItemId: rfq.items[0].id, quantity: 40, unitRate: index ? 290 : 275 }] }))
    await procurement.award(buyer, rfq.id, { quoteId: quotes[0].id })
    const po = await procurement.createPurchaseOrder(buyer, rfq.id)
    await procurement.submitPurchaseOrder(buyer, po.id)
    const poApproval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'PurchaseOrder', entityId: po.id } })
    await core.decision(manager, poApproval.id, { decision: ApprovalDecision.APPROVE, comment: 'Within approved project budget' })
    await procurement.issuePurchaseOrder(buyer, po.id)
    for (const [index, quantity] of [15, 25].entries()) {
      await new Promise((resolve) => setTimeout(resolve, 5)) // distinct generated receipt references
      await procurement.createReceipt(storekeeper, po.id, { siteId: site.id, deliveryNoteNumber: `DEMO-DN-0${index + 1}`, items: [{ purchaseOrderItemId: po.items[0].id, receivedQuantity: quantity, acceptedQuantity: quantity, rejectedQuantity: 0 }] })
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
    const pending = await core.createMaterialRequest(siteEngineer, project.id, { purpose: 'DEMO STORY - reinforcement for upper floors', siteId: site.id, items: [{ description: 'Reinforcing steel', unit: 'ton', requestedQuantity: 12, costCodeId: costCode.id }] })
    await core.submitMaterialRequest(siteEngineer, pending.id)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await core.createMaterialRequest(siteEngineer, project.id, { purpose: 'DEMO STORY - masonry supplies draft', siteId: site.id, items: [{ description: 'Concrete blocks', unit: 'ea', requestedQuantity: 500, costCodeId: costCode.id }] })
    await new Promise((resolve) => setTimeout(resolve, 5))
    const comparison = await procurement.createRfq(buyer, project.id, { title: 'DEMO STORY - compare electrical cable offers', items: [{ description: 'Electrical cable, low voltage', unit: 'm', quantity: 1000, costCodeId: costCode.id }], supplierIds: suppliers.map((supplier) => supplier.id) })
    await procurement.issueRfq(buyer, comparison.id)
    for (const [index, supplier] of suppliers.entries()) await procurement.createQuote(buyer, comparison.id, { supplierId: supplier.id, quoteNumber: `DEMO-CABLE-0${index + 1}`, taxRate: 0, deliveryDays: index ? 10 : 5, items: [{ rfqItemId: comparison.items[0].id, quantity: 1000, unitRate: index ? 18 : 17 }] })
    const approvedExpense = await procurement.createExpense(siteEngineer, project.id, { siteId: site.id, costCodeId: costCode.id, category: 'Transport', description: 'DEMO STORY - approved transport', amount: 1000, taxAmount: 150, expenseDate: '2026-01-14', payee: 'Demo transport provider' })
    await procurement.submitExpense(siteEngineer, approvedExpense.id)
    const transportApproval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'Expense', entityId: approvedExpense.id } })
    await core.decision(manager, transportApproval.id, { decision: ApprovalDecision.APPROVE, comment: 'Delivery costs approved' })
    await new Promise((resolve) => setTimeout(resolve, 5))
    const expense = await procurement.createExpense(siteEngineer, project.id, { siteId: site.id, costCodeId: costCode.id, category: 'Equipment', description: 'DEMO STORY - posted site equipment', amount: 3200, taxAmount: 480, expenseDate: '2026-01-15', payee: 'Demo equipment supplier' })
    await procurement.submitExpense(siteEngineer, expense.id)
    const expenseApproval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'Expense', entityId: expense.id } })
    await core.decision(manager, expenseApproval.id, { decision: ApprovalDecision.APPROVE, comment: 'Site equipment hire approved' })
    await procurement.postExpense(finance, expense.id)
  }
  // Stable, additive presentation fixtures. These names/codes are reserved for
  // the isolated demo and never remove or overwrite interactive test records.
  const demoProject = await prisma.project.findUniqueOrThrow({ where: { companyId_code: { companyId: company.id, code: 'DEMO-01' } } })
  const demoSite = await prisma.site.findUniqueOrThrow({ where: { projectId_code: { projectId: demoProject.id, code: 'MAIN' } } })
  const adminUser = users.find((entry) => entry.role === SystemRole.ADMIN)!.user
  const admin = { id: adminUser.id, email: adminUser.email, companyId: company.id, role: SystemRole.ADMIN }
  const audit = new AuditService(prisma as never)
  const operations = new OperationsService(prisma as never, audit)
  const subcontractor = await prisma.subcontractor.upsert({ where: { companyId_code: { companyId: company.id, code: 'DEMO-SUB-01' } }, update: {}, create: { companyId: company.id, code: 'DEMO-SUB-01', name: 'Demo Foundation Works', specialties: 'Formwork and concrete foundations' } })
  if (!await prisma.subcontract.findUnique({ where: { companyId_contractNumber: { companyId: company.id, contractNumber: 'DEMO-SC-01' } } })) await operations.createContract(admin, demoProject.id, { subcontractorId: subcontractor.id, contractNumber: 'DEMO-SC-01', scope: 'Foundation formwork and concrete placement', contractAmount: 40000, retentionPercentage: 5, status: 'ACTIVE' })
  const boqItem = await prisma.boqItem.findFirstOrThrow({ where: { companyId: company.id, projectId: demoProject.id, code: '01' } })
  if (!await prisma.progressUpdate.findFirst({ where: { companyId: company.id, projectId: demoProject.id, notes: 'DEMO STORY - foundation measurement' } })) {
    // Never overwrite an existing quantity entered during a demonstration.
    if (boqItem.executedQuantity.equals(0)) await operations.createProgress(admin, demoProject.id, { siteId: demoSite.id, boqItemId: boqItem.id, measuredQuantity: 35, progressPercent: 35, measuredDate: '2026-11-15', notes: 'DEMO STORY - foundation measurement' })
    else console.warn('Skipped demo BOQ measurement because the item already has execution data.')
  }
  const documentName = 'DEMO Foundation Site Note.txt'
  if (!preview && !await prisma.document.findFirst({ where: { companyId: company.id, projectId: demoProject.id, name: documentName } })) {
    const storage = new DocumentStorageService()
    const binary = Buffer.from('Synthetic MASAR demo: foundation site note, revision 1. No customer data.\n', 'utf8')
    const stored = await storage.store(company.id, documentName, binary)
    await operations.createDocument(admin, { projectId: demoProject.id, name: documentName, originalName: documentName, mimeType: 'text/plain', size: stored.size, storageKey: stored.storageKey })
  }
  console.log('Synthetic MASAR demonstration data prepared in the isolated demo database.')
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
