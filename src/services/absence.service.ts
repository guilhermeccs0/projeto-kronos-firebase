import { addDoc, collection, deleteDoc, doc, getDoc, getDocs } from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import { IAbsence, ICreateAbsenceInput } from '../interfaces';
import { scheduleService } from './schedule.service';
import { technicianService } from './technician.service';

const ABSENCES_COL = 'absences';

export const absenceService = {
  async list(): Promise<IAbsence[]> {
    const db = getFirebaseDb();
    const [snap, technicians] = await Promise.all([
      getDocs(collection(db, ABSENCES_COL)),
      technicianService.list(),
    ]);
    const techMap = new Map(technicians.map((t) => [t.id, t]));
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<IAbsence, 'id'>;
        return {
          id: d.id,
          ...data,
          technician: techMap.get(data.technicianId),
        };
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  },

  async create(input: ICreateAbsenceInput): Promise<IAbsence> {
    if (input.endDate < input.startDate) {
      throw new Error('A data final deve ser maior ou igual à data inicial.');
    }

    const db = getFirebaseDb();
    const data: Omit<IAbsence, 'id'> = {
      technicianId: input.technicianId,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      notes: input.notes?.trim() || null,
      createdAt: new Date().toISOString(),
    };

    const ref = await addDoc(collection(db, ABSENCES_COL), data);
    const created: IAbsence = { id: ref.id, ...data };

    await scheduleService.syncAbsenceToWeeks(created);
    return created;
  },

  async remove(id: string): Promise<void> {
    const db = getFirebaseDb();
    const ref = doc(db, ABSENCES_COL, id);
    const snap = await getDoc(ref);
    const existing = snap.exists()
      ? ({ id: snap.id, ...(snap.data() as Omit<IAbsence, 'id'>) } as IAbsence)
      : null;

    await deleteDoc(ref);
    if (existing) {
      await scheduleService.restoreShiftsAfterAbsenceRemoved(existing);
    }
  },
};
