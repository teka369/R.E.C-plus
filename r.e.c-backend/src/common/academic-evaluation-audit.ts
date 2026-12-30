import { AcademicEvaluation, Prisma } from '@prisma/client';
import { Actor } from './tenant';

type EvaluationSnapshot = Pick<
  AcademicEvaluation,
  | 'id'
  | 'academicOfferingId'
  | 'titulo'
  | 'tipo'
  | 'porcentaje'
  | 'orden'
  | 'termSlot'
  | 'competencyCategory'
>;

/** Template and note changes share the transaction, rather than relying on
 * global delegate interception (which does not wrap transaction delegates).
 */
export async function auditAcademicEvaluation(
  tx: Prisma.TransactionClient,
  actor: Actor,
  school: number,
  previous: EvaluationSnapshot | null,
  next: EvaluationSnapshot | null,
) {
  if (!previous && !next) return;
  const snapshot = (ev: EvaluationSnapshot): Prisma.InputJsonObject => ({
    academicOfferingId: ev.academicOfferingId,
    titulo: ev.titulo,
    tipo: ev.tipo,
    porcentaje: ev.porcentaje,
    orden: ev.orden,
    termSlot: ev.termSlot,
    competencyCategory: ev.competencyCategory,
  });
  await tx.auditLog.create({
    data: {
      userId: actor.userId,
      institutionId: school,
      tableName: 'AcademicEvaluation',
      action: !previous ? 'CREATE' : !next ? 'DELETE' : 'UPDATE',
      recordId: String((next ?? previous)!.id),
      oldValues: previous ? snapshot(previous) : Prisma.DbNull,
      newValues: next ? snapshot(next) : Prisma.DbNull,
    },
  });
}
