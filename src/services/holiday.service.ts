import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import { ICreateHolidayInput, IHoliday } from '../interfaces';

const HOLIDAYS_COL = 'holidays';

export const holidayService = {
  async list(): Promise<IHoliday[]> {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, HOLIDAYS_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IHoliday, 'id'>) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  async upsertByDate(input: ICreateHolidayInput): Promise<IHoliday> {
    const all = await this.list();
    const existing = all.find((h) => h.date === input.date);
    const db = getFirebaseDb();
    const isClosed = Boolean(input.semPlantao);

    if (existing) {
      const updated = {
        name: input.name.trim(),
        remuneradoExtra: isClosed ? false : input.remuneradoExtra,
        semPlantao: isClosed,
        tech1Id: isClosed ? null : input.tech1Id !== undefined ? input.tech1Id || null : existing.tech1Id ?? null,
        tech2Id: isClosed ? null : input.tech2Id !== undefined ? input.tech2Id || null : existing.tech2Id ?? null,
      };
      await updateDoc(doc(db, HOLIDAYS_COL, existing.id), updated);
      return { ...existing, ...updated };
    }

    const data: Omit<IHoliday, 'id'> = {
      date: input.date,
      name: input.name.trim(),
      remuneradoExtra: isClosed ? false : input.remuneradoExtra,
      semPlantao: isClosed,
      tech1Id: isClosed ? null : input.tech1Id || null,
      tech2Id: isClosed ? null : input.tech2Id || null,
      createdAt: new Date().toISOString(),
    };
    const ref = await addDoc(collection(db, HOLIDAYS_COL), data);
    return { id: ref.id, ...data };
  },

  async updateById(id: string, input: ICreateHolidayInput): Promise<IHoliday> {
    const db = getFirebaseDb();
    const isClosed = Boolean(input.semPlantao);
    const updated = {
      date: input.date,
      name: input.name.trim(),
      remuneradoExtra: isClosed ? false : input.remuneradoExtra,
      semPlantao: isClosed,
      tech1Id: isClosed ? null : input.tech1Id || null,
      tech2Id: isClosed ? null : input.tech2Id || null,
    };
    await updateDoc(doc(db, HOLIDAYS_COL, id), updated);
    return { id, ...updated, createdAt: new Date().toISOString() };
  },

  async remove(id: string): Promise<void> {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, HOLIDAYS_COL, id));
  },
};
