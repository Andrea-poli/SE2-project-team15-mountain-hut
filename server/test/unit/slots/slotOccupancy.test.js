import { beforeEach, describe, expect, it, vi } from 'vitest';

const { allocationsForSlots, closeDb, getDb } = vi.hoisted(() => ({
  allocationsForSlots: vi.fn(),
  closeDb: vi.fn().mockResolvedValue(undefined),
  getDb: vi.fn(),
}));

vi.mock('../../../src/dao/bookingDao.js', () => ({ allocationsForSlots }));
vi.mock('../../../src/dao/db.js', () => ({ closeDb, getDb }));

import { withOccupancy } from '../../../src/services/slotService.js';

const db = {};

beforeEach(() => {
  vi.clearAllMocks();
  getDb.mockResolvedValue(db);
  allocationsForSlots.mockResolvedValue([]);
});

describe('withOccupancy', () => {
  it('adds per-table counts and sums them for each slot across multiple slots', async () => {
    const slots = [
      {
        id: 10,
        tables: [
          { id: 101, name: 'T1', seats: 4 },
          { id: 102, name: 'T2', seats: 6 },
        ],
      },
      { id: 11, tables: [{ id: 201, name: 'T1', seats: 5 }] },
    ];
    allocationsForSlots.mockResolvedValue([
      { slotTableId: 101, seats: 3 },
      { slotTableId: 102, seats: 2 },
      { slotTableId: 201, seats: 4 },
    ]);

    await expect(withOccupancy(slots)).resolves.toEqual([
      {
        id: 10,
        bookedSeats: 5,
        freeSeats: 5,
        tables: [
          { id: 101, name: 'T1', seats: 4, bookedSeats: 3, freeSeats: 1 },
          { id: 102, name: 'T2', seats: 6, bookedSeats: 2, freeSeats: 4 },
        ],
      },
      {
        id: 11,
        bookedSeats: 4,
        freeSeats: 1,
        tables: [{ id: 201, name: 'T1', seats: 5, bookedSeats: 4, freeSeats: 1 }],
      },
    ]);
    expect(allocationsForSlots).toHaveBeenCalledOnce();
    expect(allocationsForSlots).toHaveBeenCalledWith(db, [10, 11]);
  });

  it('includes an empty table and a full table at their count boundaries', async () => {
    const slots = [{
      id: 12,
      tables: [
        { id: 301, name: 'T1', seats: 4 },
        { id: 302, name: 'T2', seats: 6 },
      ],
    }];
    allocationsForSlots.mockResolvedValue([{ slotTableId: 302, seats: 6 }]);

    await expect(withOccupancy(slots)).resolves.toEqual([{
      id: 12,
      bookedSeats: 6,
      freeSeats: 4,
      tables: [
        { id: 301, name: 'T1', seats: 4, bookedSeats: 0, freeSeats: 4 },
        { id: 302, name: 'T2', seats: 6, bookedSeats: 6, freeSeats: 0 },
      ],
    }]);
  });
});
