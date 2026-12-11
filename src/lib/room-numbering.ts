export interface RoomTypeInventory {
  id: number;
  totalInventory: number;
}

export interface NumberedRoom {
  floor: number;
  roomTypeId: number;
  roomNumber: string;
}

export function generateRoomNumbers(roomTypes: RoomTypeInventory[]): NumberedRoom[] {
  return roomTypes.flatMap((roomType, index) => {
    const inventory = Math.max(0, Math.floor(Number(roomType.totalInventory)));
    const floor = index + 1;
    return Array.from({ length: inventory }, (_, roomIndex) => ({
      floor,
      roomTypeId: roomType.id,
      roomNumber: `${floor}${String(roomIndex + 1).padStart(2, "0")}`,
    }));
  });
}
