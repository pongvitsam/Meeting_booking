import "server-only";
import { prisma } from "./db";

const NOTICE_KEY = "home_notice";
// ข้อความเริ่มต้นเมื่อแอดมินยังไม่เคยแก้ (แอดมินบันทึกเป็นค่าว่างเพื่อซ่อนข้อความได้)
export const DEFAULT_NOTICE = "กรณีไม่ใช่ ฝบว. ให้ติดต่อหน้าห้องโทร .....";

export async function getHomeNotice(): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key: NOTICE_KEY } });
  return row ? row.value : DEFAULT_NOTICE;
}

export async function setHomeNotice(value: string) {
  await prisma.setting.upsert({
    where: { key: NOTICE_KEY },
    update: { value },
    create: { key: NOTICE_KEY, value },
  });
}
