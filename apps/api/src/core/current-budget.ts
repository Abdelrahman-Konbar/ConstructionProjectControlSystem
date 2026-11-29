import { Prisma, PrismaClient } from '@prisma/client'

/** Latest revision per project, including older projects whose only revision is draft. */
export async function currentBudgetTotal(prisma: PrismaClient, companyId: string, projectIds: string[]) {
  const budgets = await prisma.budget.findMany({ where: { companyId, projectId: { in: projectIds } }, orderBy: { version: 'desc' }, select: { id: true, projectId: true } })
  const seen = new Set<string>()
  const ids = budgets.filter((budget) => { if (seen.has(budget.projectId)) return false; seen.add(budget.projectId); return true }).map((budget) => budget.id)
  const lines = ids.length ? await prisma.budgetLine.findMany({ where: { companyId, projectId: { in: projectIds }, budgetId: { in: ids } }, select: { revised: true } }) : []
  return lines.reduce((sum, line) => sum.plus(line.revised), new Prisma.Decimal(0))
}
